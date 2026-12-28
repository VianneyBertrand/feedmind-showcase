import { describe, it, expect } from 'vitest';
import {
  parseSummaryContent,
  stripTrailingTldr,
} from '../../src/lib/export/parseContent';

const COMBINED = `Le créateur teste le nouveau mode vocal de ChatGPT intégré à Codex, explorant ses capacités de multitâche.

- **ChatGPT Voice ne fonctionne pas avec Open Codex** — L'incompatibilité entre les deux instances empêche le lancement.
- **Le mode vocal utilise un modèle différent des chats textuels** — Les réponses sont plus courtes et rapides.

---

ChatGPT Voice intégré à Codex offre une interaction fluide et créative.`;

describe('stripTrailingTldr', () => {
  it('removes the trailing --- / TL;DR block', () => {
    const out = stripTrailingTldr(COMBINED);
    expect(out).not.toContain('interaction fluide');
    expect(out).not.toContain('---');
    expect(out).toContain('ChatGPT Voice ne fonctionne pas');
  });

  it('leaves content without a delimiter untouched', () => {
    const text = 'Just a narrative paragraph.';
    expect(stripTrailingTldr(text)).toBe('Just a narrative paragraph.');
  });

  it('does not confuse an em-dash bullet separator with a --- delimiter', () => {
    const text = '- **Titre** — description sans délimiteur.';
    expect(stripTrailingTldr(text)).toBe(text);
  });
});

describe('parseSummaryContent', () => {
  it('extracts the intro paragraph and drops the trailing TL;DR', () => {
    const { intro } = parseSummaryContent(COMBINED);
    expect(intro).toBe(
      'Le créateur teste le nouveau mode vocal de ChatGPT intégré à Codex, explorant ses capacités de multitâche.',
    );
    expect(intro).not.toContain('interaction fluide');
  });

  it('splits each bullet into a bold title and its description', () => {
    const { bullets } = parseSummaryContent(COMBINED);
    expect(bullets).toHaveLength(2);
    expect(bullets[0]).toEqual({
      title: 'ChatGPT Voice ne fonctionne pas avec Open Codex',
      description: "L'incompatibilité entre les deux instances empêche le lancement.",
    });
    expect(bullets[1].title).toBe('Le mode vocal utilise un modèle différent des chats textuels');
    expect(bullets[1].description).toBe('Les réponses sont plus courtes et rapides.');
  });

  it('never leaks the duplicated TL;DR into any parsed field', () => {
    const parsed = parseSummaryContent(COMBINED);
    expect(JSON.stringify(parsed)).not.toContain('interaction fluide');
  });

  it('normalizes a lowercase, unpunctuated description', () => {
    const { bullets } = parseSummaryContent('- **Claim** — evidence without punctuation');
    expect(bullets[0].description).toBe('Evidence without punctuation.');
  });

  it('handles unicode • bullets', () => {
    const { bullets } = parseSummaryContent('• **Claim** — Some evidence.');
    expect(bullets).toHaveLength(1);
    expect(bullets[0].title).toBe('Claim');
  });

  it('treats a bullet with no title/description separator as title-only', () => {
    const { bullets } = parseSummaryContent('- A plain bullet with no bold.');
    expect(bullets[0]).toEqual({ title: 'A plain bullet with no bold.', description: '' });
  });

  it('returns the whole text as intro when there are no bullets', () => {
    const { intro, bullets } = parseSummaryContent('One paragraph.\n\nAnother paragraph.');
    expect(bullets).toHaveLength(0);
    expect(intro).toBe('One paragraph.\n\nAnother paragraph.');
  });
});
