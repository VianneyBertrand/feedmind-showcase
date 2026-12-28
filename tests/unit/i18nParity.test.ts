import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { translations } from '../../src/lib/i18n/translations';

/**
 * The dictionary's four failure modes, each of which shipped at least once.
 *
 *  (a) A key present in one language and not the other — the renderer falls
 *      back to printing the dotted path, so `feed.searchCreators` appears on
 *      screen instead of a label. `tsc` catches this too (the FR object is
 *      annotated with the EN shape), but only for the *shape*; this test is
 *      what makes the failure legible when it happens.
 *  (b) An empty value — same visual result as a missing key, but invisible to
 *      the type checker. `landing.problem.body3` was `''` in both languages.
 *  (c) An English string sitting in the French dictionary (or the reverse).
 *      `feed.searchCreators` read "Ajouter un créateur" in EN for months.
 *      Proper nouns legitimately collide, hence the allowlist below — which is
 *      deliberately a list of exact paths, not a substring rule, so a new
 *      untranslated key can't quietly join it.
 *  (d) A `t('…')` call naming a key that no longer exists — the risk created
 *      by pruning dead keys.
 */

type Node = string | { [k: string]: Node };

function flatten(node: Node, prefix = ''): Record<string, string> {
  if (typeof node === 'string') return { [prefix]: node };
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(node)) {
    Object.assign(out, flatten(v, prefix ? `${prefix}.${k}` : k));
  }
  return out;
}

const en = flatten(translations.en as unknown as Node);
const fr = flatten(translations.fr as unknown as Node);

/**
 * Paths whose EN and FR values are allowed to be identical: brand names,
 * units, and the two language names — a language is named in its own language,
 * which is the whole point of the interface-language picker.
 */
const IDENTICAL_ALLOWED = new Set([
  // A language is named in its own language — that is what makes the picker
  // readable whichever locale is currently active.
  'language.en',
  'language.fr',
  // Tier names and the currency symbol are brand/units, not prose.
  'upgrade.pro.name',
  'upgrade.premium.name',
  // "Plan" is the same word in both languages.
]);

describe('i18n — FR/EN parity', () => {
  it('has the same set of leaf keys in both languages', () => {
    const enKeys = Object.keys(en).sort();
    const frKeys = Object.keys(fr).sort();

    expect(frKeys.filter((k) => !(k in en))).toEqual([]);
    expect(enKeys.filter((k) => !(k in fr))).toEqual([]);
  });

  it('has no empty value in either language', () => {
    const empty = [
      ...Object.entries(en).filter(([, v]) => v.trim() === '').map(([k]) => `en:${k}`),
      ...Object.entries(fr).filter(([, v]) => v.trim() === '').map(([k]) => `fr:${k}`),
    ];
    expect(empty).toEqual([]);
  });

  it('has no untranslated French value outside the proper-noun allowlist', () => {
    const identical = Object.keys(en).filter(
      (k) => en[k] === fr[k] && !IDENTICAL_ALLOWED.has(k),
    );
    expect(identical).toEqual([]);
  });

  it('allowlists only paths that are actually identical', () => {
    // Keeps the allowlist honest: once a pair diverges (or the key is pruned),
    // its entry has to go, instead of silently excusing a future regression.
    const stale = [...IDENTICAL_ALLOWED].filter((k) => !(k in en) || en[k] !== fr[k]);
    expect(stale).toEqual([]);
  });
});

// --------------------------------------------------------------------------

const SRC = join(import.meta.dirname, '../../src');

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (/\.tsx?$/.test(name)) acc.push(p);
  }
  return acc;
}

describe('i18n — every literal t() call resolves', () => {
  it('names a key that exists in the dictionary', () => {
    const missing: string[] = [];

    for (const file of walk(SRC)) {
      if (file.endsWith(join('lib', 'i18n', 'translations.ts'))) continue;
      const source = readFileSync(file, 'utf8');
      // Literal calls only: `t('a.b.c')`. Template-literal calls build their
      // key at runtime and are out of reach of a static check.
      for (const m of source.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) {
        const key = m[1];
        if (!(key in en)) missing.push(`${file.slice(SRC.length + 1)}: ${key}`);
      }
    }

    expect(missing).toEqual([]);
  });
});
