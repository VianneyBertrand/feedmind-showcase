#!/usr/bin/env node
/**
 * Audit design-system anti-patterns (FeedMind).
 *
 * Eight checks against the rules in CLAUDE.md > "Tailwind v4 + DESIGN.md" :
 *   1. Static inline color  : style={{ color: "var(--X)" }}
 *   2. Inline color ternary : style={{ color: cond ? "var(--A)" : "var(--B)" }}
 *   3. Color-class doublons : className with two text-* color tokens
 *   3b. Typo-class doublons : className with two text-* typography tokens
 *   4. Ghost classes        : editorial token names used as `text-X` but no
 *                             `--color-X` exists in @theme (Tailwind doesn't
 *                             generate the utility → designmd-live swap fails)
 *   5. CSS cascade collision: same .text-X { } declared twice in compiled CSS
 *   6a/6b. Composite-only   : sub-prop typo (font-/leading-/tracking-) used
 *                             alongside a composite or alone (Google spec rule)
 *   7. Unitless lineHeight  : DESIGN.md `lineHeight: 1.4` (unquoted) — @google
 *                             linter drops Numbers silently, must be string
 *
 * Usage : `pnpm audit:tokens` — exits 0 if clean, 1 if findings.
 *         Check 5 needs the dev server to have built once (reads .next CSS).
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const SRC = join(ROOT, "src");

// Localise le CSS compilé pour le check 5 (collisions cascade).
// Webpack (Next legacy) émet dans `.next/dev/static/css/app/layout.css`.
// Turbopack (Next 15+) émet dans `.next/dev/static/chunks/src_app_globals_css_*.single.css`
// ET un fichier additionnel par layout. On scanne tous les `.css` produits
// par le compile du globals + des layouts pour avoir une vue complète.
function findCompiledCss() {
  const candidates = [];
  // Webpack path
  const webpackPath = join(ROOT, ".next/dev/static/css/app/layout.css");
  if (existsSync(webpackPath)) candidates.push(webpackPath);
  // Turbopack: walk .next/dev/static/chunks for globals_css / layout css
  const turboDir = join(ROOT, ".next/dev/static/chunks");
  if (existsSync(turboDir)) {
    for (const entry of readdirSync(turboDir)) {
      if (!entry.endsWith(".css")) continue;
      // Skip font module CSS — they don't carry our utilities.
      if (entry.includes("_font_")) continue;
      candidates.push(join(turboDir, entry));
    }
  }
  return candidates;
}

// ─── Tokens reconnus comme classes couleur ──────────────────────────────────
// Source : shadcn @theme inline (le pont DESIGN.md → utilities). FeedMind ne
// génère PAS de classes éditoriales (text-canvas, text-ink, text-action…) : toute
// la coloration runtime passe par le vocabulaire shadcn.
//
// Cf. CLAUDE.md > "Pont shadcn" : DESIGN.md décrit la couche sémantique
// éditoriale (canvas, ink, action, accent-time, signal-*…), le code applicatif
// utilise les noms shadcn (bg-background, text-foreground, text-primary…).
const COLOR_TOKENS = new Set([
  // shadcn bridge
  "background", "foreground",
  "card", "card-foreground",
  "popover", "popover-foreground",
  "primary", "primary-foreground",
  "muted", "muted-foreground",
  "accent", "accent-foreground",
  "secondary", "secondary-foreground",
  "destructive", "destructive-foreground",
  "success", "success-foreground",
  "warning", "warning-foreground",
  "border", "input", "ring",
  "time", "time-track", "soft-foreground",
  // DESIGN.md editorial tokens — exposés en @theme inline (étape 4 INSTALL.md
  // designmd-live v2) pour que les swaps V2 survivent au débranch. Désormais
  // valides comme classes couleur Tailwind. Listés ici pour que le check #3
  // (doublons couleur) attrape les paires mixed shadcn+éditorial comme
  // `text-foreground text-action`.
  "canvas", "surface", "surface-sunken", "surface-subtle",
  "ink", "ink-muted", "ink-soft",
  "action", "action-on", "ring-focus", "accent-time",
  "hairline", "field-line",
  "signal-danger", "signal-danger-on",
  "signal-success", "signal-success-on",
  "signal-warning", "signal-warning-on",
]);

// Ghost classes restantes — noms `text-X` / `bg-X` qui ne correspondent à
// AUCUN `--color-X` exposé sous @theme inline. Tailwind ne génère donc pas
// d'utility → designmd-live échoue silencieusement.
// Liste désormais vide après l'exposition des tokens éditoriaux à l'étape 4.
// À enrichir si on découvre de nouvelles ghost classes via le rendu.
const INVALID_CLASSES = [];

// Typography scale (DESIGN.md `typography:` block). Deux de ces classes dans
// la même className = TYPO doublon (font-size collision, cascade décide).
const TYPO_TOKENS = new Set([
  "display-lg", "display-md", 
  "title-xl", "title-md", "title-sm",
  "body-lg", "body", "body-sm",
  "caption", 
  "mono", "mono-sm",
]);

// Sub-props définies pour chaque composite (lecture DESIGN.md `typography:`).
// Map composite → Set des sub-props gérées ({fontWeight, lineHeight,
// letterSpacing}). Utilisée par check 6 : si `text-{composite}` est présent
// dans une className et qu'une utility sub-prop voisine (font-X, leading-X,
// tracking-X) touche une sub-prop déjà dans ce Set, c'est une redondance ou
// un override — surface dans le panel designmd-live comme 2 rows compétitives.
function parseTypographySubProps() {
  const designMd = join(ROOT, "DESIGN.md");
  if (!existsSync(designMd)) return new Map();
  const content = readFileSync(designMd, "utf8");
  // Extract `typography:` YAML block — stop at next top-level key (line that
  // starts with a non-space letter at col 0). Crude but DESIGN.md is hand-
  // written so this stays stable.
  const lines = content.split("\n");
  const start = lines.findIndex((l) => /^typography\s*:\s*$/.test(l));
  if (start < 0) return new Map();
  const block = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^[A-Za-z]/.test(lines[i])) break;
    block.push(lines[i]);
  }
  const map = new Map();
  let currentComposite = null;
  for (const line of block) {
    const compMatch = line.match(/^\s\s([a-z][a-z0-9-]*)\s*:\s*$/);
    if (compMatch) {
      currentComposite = compMatch[1];
      map.set(currentComposite, new Set());
      continue;
    }
    if (!currentComposite) continue;
    const subMatch = line.match(/^\s{4,}([a-zA-Z]+)\s*:/);
    if (subMatch) {
      const key = subMatch[1];
      if (key === "fontWeight" || key === "lineHeight" || key === "letterSpacing") {
        map.get(currentComposite).add(key);
      }
    }
  }
  return map;
}
const TYPO_SUBPROPS = parseTypographySubProps();

// Tailwind utility prefixes → sub-prop they set. Per Google DESIGN.md, NONE
// of these should be used standalone : la typo doit toujours passer par un
// composite (text-{display|title|body|caption|tag|mono…}) qui embarque size,
// weight, line-height, letter-spacing en bloc.
const SUBPROP_PREFIX = [
  // font-X (weight) — only weight-related forms (font-{thin..black, number}).
  // Excludes font-sans/mono/serif (family) which are legitimate fallback when
  // the composite doesn't pin a family, and font-feature-settings / font-variant.
  { re: /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black|[1-9]00)$/, prop: "fontWeight" },
  // leading-X — all line-height forms (none|tight|snug|normal|relaxed|loose|N|[X])
  { re: /^leading-/, prop: "lineHeight" },
  // tracking-X — letter-spacing
  { re: /^tracking-/, prop: "letterSpacing" },
  // text-{tailwind raw size} — competes with DESIGN.md composites.
  // text-xs/sm/base/lg/xl/2xl…9xl sont des composites Tailwind par défaut
  // PAS dans DESIGN.md → leur usage contourne le design system.
  // Exclut text-{align} (left/right/center/justify/start/end) qui sont des
  // alignment utilities, pas des sizes.
  { re: /^text-(xs|sm|base|lg|[1-9]?xl)$/, prop: "fontSize" },
];

// Per Google DESIGN.md : tout `font-X` / `leading-X` / `tracking-X` /
// `text-{taille Tailwind}` est un anti-pattern. La typo doit passer par
// un composite DESIGN.md, point.
//
// La sortie distingue 3 cas pour aider à prioriser le fix :
//   - conflict  : composite voisin gère déjà cette sub-prop ET valeur différente
//                 (bug visible : casse le composite, ex. text-tag leading-normal)
//   - redundant : composite voisin gère déjà cette sub-prop ET même valeur
//                 (bruit : pas de bug visible, mais 2 rows panel inutiles)
//   - lone      : aucun composite voisin → sub-prop utilisée comme decision
//                 typo directe, ce qui contourne le design system
function rawTypoUtilities(className) {
  const out = []; // [{ override, prop, severity, composite? }]
  const tokens = className.split(/\s+/);
  // Find any text-{composite} from DESIGN.md present
  const composites = [];
  for (const t of tokens) {
    if (/[a-zA-Z0-9\]]:/.test(t)) continue;
    if (!t.startsWith("text-")) continue;
    const suffix = t.slice("text-".length).replace(/\/.*$/, "");
    if (TYPO_TOKENS.has(suffix) && TYPO_SUBPROPS.has(suffix)) {
      composites.push(suffix);
    }
  }
  // Walk all tokens, classify each sub-prop utility
  for (const t of tokens) {
    if (/[a-zA-Z0-9\]]:/.test(t)) continue;
    for (const { re, prop } of SUBPROP_PREFIX) {
      if (!re.test(t)) continue;
      // Composite-adjacent case → severity depends on whether composite
      // manages this prop too.
      const conflictComposites = composites.filter((c) => TYPO_SUBPROPS.get(c).has(prop));
      // Arbitrary values (tracking-[-0.8px], leading-[1.7], font-[600]) are
      // ad-hoc decisions hors-DESIGN.md. Even if the composite doesn't
      // declare this prop in DESIGN.md, designmd-live v2 emits a runtime
      // rule for the composite that often touches the prop anyway (fallback
      // resolution) — which then OVERRIDES the arbitrary utility when v2 is
      // connected, and reverts at disconnect → visual diff branched/debranched.
      // Flag arbitraries adjacent to ANY composite as composite-adjacent
      // regardless of DESIGN.md's strict declaration. Safer net.
      const isArbitrary = /\[.*\]/.test(t);
      if (conflictComposites.length > 0) {
        out.push({
          override: t,
          prop,
          severity: "composite-adjacent",
          composite: `text-${conflictComposites[0]}`,
        });
      } else if (isArbitrary && composites.length > 0) {
        out.push({
          override: t,
          prop,
          severity: "composite-adjacent",
          composite: `text-${composites[0]} (composite ne déclare pas ${prop}, mais V2 peut quand même émettre une valeur à runtime)`,
        });
      } else {
        // Lone usage : no composite, OR composite present but doesn't define
        // this prop. Still flagged because per Google DESIGN.md spec, typo
        // decisions go through composites.
        out.push({
          override: t,
          prop,
          severity: "lone",
        });
      }
    }
  }
  return out;
}

const findings = {
  staticInline: [],   // [{ file, line, snippet }]
  ternaryInline: [],
  doublons: [],       // color doublons (two BASE color classes same property)
  variantConflict: [], // check 3c: base color + variant color same property (cascade-risky after V2 swap)
  typoDoublons: [],   // typography doublons (same font-size scale collision)
  invalid: [],
  cssCollisions: [],  // [{ class: 'text-muted', count: 2 }]
  rawTypo: [], // check 6: any font-/leading-/tracking-/text-{tw-size} (Google DESIGN.md composite-only rule)
  unquotedLineHeight: [], // check 7: DESIGN.md `lineHeight: <number>` (must be quoted for @google/design.md linter to parse it)
  handWritten: [], // check 9
  spacingCollision: [], // check 8: DESIGN.md spacing names that collide with Tailwind containers (max-w-X breaks)
};

// ─── Check 7 : unitless lineHeight in DESIGN.md must be quoted ──────────────
// @google/design.md@0.1.1 linter only parses typography.X.lineHeight when the
// YAML value is a string. Authors who write `lineHeight: 1.4` (the spec-natural
// unitless form) get YAML Number → linter drops it silently → designmd-live
// inspector flags every typo composite as "off" because the scanner can't
// match the computed line-height against any token. Workaround : quote the
// value so YAML keeps it as a string.
//
// designmd-live v2 (parse.ts) auto-quotes before lint() now, but keeping the
// audit makes DESIGN.md compatible with `npx @google/design.md lint` direct
// and prevents the regression resurfacing for anyone bypassing designmd-live.
function auditDesignMdLineHeights() {
  const designMd = join(ROOT, "DESIGN.md");
  if (!existsSync(designMd)) return;
  const lines = readFileSync(designMd, "utf8").split("\n");
  const re = /^(\s*lineHeight:\s*)(-?\d+(?:\.\d+)?)\s*$/;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(re);
    if (!m) continue;
    findings.unquotedLineHeight.push({
      line: i + 1,
      value: m[2],
      snippet: lines[i].trim(),
    });
  }
}
auditDesignMdLineHeights();

// ─── Check 8 : DESIGN.md spacing names that collide with Tailwind containers ─
// Tailwind 4 uses `--spacing-X` to generate `mt-X / p-X / gap-X` AND fallback
// for `max-w-X / w-X / h-X`. If DESIGN.md exposes spacing tokens with names
// like `2xl`, `3xl`, `4xl`, `5xl`, `6xl`, `7xl` (= Tailwind container names),
// then `--spacing-3xl: 48px` overrides `--container-3xl: 48rem` and modals/
// layouts using `max-w-3xl` shrink to 48px. Catastrophic for the visual.
// See INSTALL.md D3 — pattern Resend: use `xxl/section/page-top/band`
// for big values instead. Small collisions (`xs/sm/md/lg/xl`) are acceptable
// (max-w-X usages can migrate to max-w-[Xrem] arbitraires), but the big ones
// are blockers.
function auditSpacingCollision() {
  const designMd = join(ROOT, "DESIGN.md");
  if (!existsSync(designMd)) return;
  const raw = readFileSync(designMd, "utf8");
  const m = raw.match(/^spacing:\s*\n((?:\s+.*\n)+)/m);
  if (!m) return;
  const body = m[1];
  const COLLIDING_BIG = new Set(["2xl", "3xl", "4xl", "5xl", "6xl", "7xl"]);
  const COLLIDING_SMALL = new Set(["xs", "sm", "md", "lg", "xl"]);
  const lineRe = /^\s+([a-z0-9-]+):\s*([^\s]+)/gm;
  let line;
  while ((line = lineRe.exec(body))) {
    const name = line[1];
    if (COLLIDING_BIG.has(name)) {
      findings.spacingCollision.push({
        token: name,
        severity: "blocker",
        reason: `${name} collisionne avec --container-${name} → max-w-${name} et autres breakpoint utilities cassent visuellement. Renommer (e.g. xxl/section/page-top/band).`,
      });
    } else if (COLLIDING_SMALL.has(name) && usesContainerSize(name)) {
      findings.spacingCollision.push({
        token: name,
        severity: "warning",
        reason: `${name} est utilisé comme taille de conteneur (max-w-${name}…) alors que --spacing-${name} l'écrase : écrire max-w-[Xrem].`,
      });
    }
  }
}
auditSpacingCollision();

// xs..xl are also spacing names: harmless until a class asks for the container size.
function usesContainerSize(name) {
  const re = new RegExp(`(?<![a-z-])(?:min-w|max-w|basis)-${name}(?![a-z0-9-])`);
  return readdirSync(join(ROOT, "src"), { recursive: true })
    .filter((f) => /\.tsx?$/.test(f))
    .some((f) => re.test(readFileSync(join(ROOT, "src", f), "utf8")));
}

// ─── Walk src/ for .tsx and .ts ─────────────────────────────────────────────
function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    const s = statSync(p);
    if (s.isDirectory()) {
      if (entry === "node_modules" || entry.startsWith(".")) continue;
      yield* walk(p);
    } else if (entry.endsWith(".tsx") || entry.endsWith(".ts")) {
      yield p;
    }
  }
}

const STATIC_INLINE_RE =
  /style=\{\{[^{}]*color\s*:\s*"var\(--[a-z0-9-]+\)"/;
const TERNARY_INLINE_RE =
  /style=\{\{[^{}]*color\s*:\s*[^{}"]*\?\s*"var\(/;
// Match a className=" ... " string literal value. Captures the inner string.
const CLASSNAME_STR_RE = /className="([^"]+)"/g;
// Match a string literal inside className={cn("..." | clsx(...) etc.)} on the
// first string arg only. Catches the bulk; conditional variants in extra args
// are checked separately by the literal scanner above.
const CLASSNAME_CN_RE = /className=\{(?:cn|clsx|cva|tw|twMerge)\(\s*"([^"]+)"/g;

function tokensIn(className, whitelist) {
  // Only count BASE classes (no variant prefix). A variant like `hover:text-X`
  // or `dark:text-Y` is state-specific and not a doublon when paired with a
  // base `text-Z`. We only flag two BASE classes competing in the default state.
  const tokens = className.split(/\s+/);
  const matches = [];
  for (const t of tokens) {
    if (/[a-zA-Z0-9\]]:/.test(t)) continue; // skip variants
    const noOpacity = t.replace(/\/.*$/, ""); // strip /40 opacity
    if (!noOpacity.startsWith("text-")) continue;
    const suffix = noOpacity.slice("text-".length);
    if (whitelist.has(suffix)) matches.push(noOpacity);
  }
  return matches;
}
function colorTokensIn(className) {
  return tokensIn(className, COLOR_TOKENS);
}

// Like colorTokensIn but also catches VARIANT color classes (`dark:text-X`,
// `hover:bg-X`, etc.). Used by check 3c to detect base+variant conflicts that
// cascade-fight after a V2 swap. Returns objects {token, prefix, variant}.
function colorClassesWithVariantsIn(className) {
  const tokens = className.split(/\s+/);
  const out = [];
  for (const t of tokens) {
    // Strip opacity /40, /50…
    const noOpacity = t.replace(/\/.*$/, "");
    // Split off variant prefix(es) (dark:, hover:, md:, group-hover:, etc.)
    const colonIdx = noOpacity.lastIndexOf(":");
    const variant = colonIdx >= 0 ? noOpacity.slice(0, colonIdx) : "";
    const base = colonIdx >= 0 ? noOpacity.slice(colonIdx + 1) : noOpacity;
    // Match <prefix>-<token>
    const m = base.match(/^(text|bg|border|fill|stroke|outline|placeholder|caret|accent|decoration|ring|shadow)-(.+)$/);
    if (!m) continue;
    const [, prefix, tok] = m;
    if (!COLOR_TOKENS.has(tok)) continue;
    out.push({ raw: t, prefix, token: tok, variant });
  }
  return out;
}
function typoTokensIn(className) {
  return tokensIn(className, TYPO_TOKENS);
}

for (const file of walk(SRC)) {
  const content = readFileSync(file, "utf8");
  const rel = relative(ROOT, file);
  const lines = content.split("\n");

  // File-level opt-out: skip files with @design-tokens-ignore in the first 5 lines.
  if (lines.slice(0, 5).some((l) => l.includes("@design-tokens-ignore"))) continue;

  // Check 1 + 2 : scan line by line for inline style anti-patterns
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (TERNARY_INLINE_RE.test(line)) {
      findings.ternaryInline.push({ file: rel, line: i + 1, snippet: line.trim() });
    } else if (STATIC_INLINE_RE.test(line)) {
      findings.staticInline.push({ file: rel, line: i + 1, snippet: line.trim() });
    }
  }

  // Check 3 : doublons in className strings (literal or cn() first arg).
  const checkClassName = (m) => {
    const className = m[1];
    const colors = colorTokensIn(className);
    const typos = typoTokensIn(className);
    const lineNo = content.slice(0, m.index).split("\n").length;

    // Typo : flag if 2+ unique tokens OR an exact duplicate of one token.
    const typoUnique = new Set(typos);
    if (typoUnique.size >= 2 || (typos.length >= 2 && typoUnique.size === 1)) {
      findings.typoDoublons.push({
        file: rel,
        line: lineNo,
        tokens: typos.length > typoUnique.size
          ? `${[...typoUnique].join(" + ")} (duplicated)`
          : [...typoUnique].join(" + "),
        snippet: className.length > 100 ? className.slice(0, 100) + "…" : className,
      });
    }

    const unique = new Set(colors);
    if (unique.size >= 2) {
      findings.doublons.push({
        file: rel,
        line: lineNo,
        tokens: [...unique].join(" + "),
        snippet: className.length > 100 ? className.slice(0, 100) + "…" : className,
      });
    }

    // Check 3c : base color + variant color of same prefix that CASCADE-CONFLICT.
    // Variants split into two groups :
    //   - STATE transitoires (hover, focus, active, focus-visible, disabled, etc.)
    //     → conflit accepté par design (hover change couleur intentionnellement)
    //   - PERMANENTES (dark, light, media-query, group-*, peer-*, data-*)
    //     → cascade ressort souvent APRÈS la base dans le CSS compilé → variant
    //       gagne au moment où la condition est active. C'est ce qu'on flag.
    // Aussi : si base.token === variant.token (e.g. `text-X dark:text-X`),
    // c'est un shadcn pattern verbose mais pas un conflit visuel.
    const STATE_VARIANTS = new Set([
      "hover", "focus", "focus-visible", "focus-within", "active",
      "disabled", "visited", "checked", "first", "last", "odd", "even",
    ]);
    const allColorClasses = colorClassesWithVariantsIn(className);
    const byPrefix = new Map(); // prefix → { base: [tokens], permVariants: [{token, variant}] }
    for (const c of allColorClasses) {
      if (!byPrefix.has(c.prefix)) byPrefix.set(c.prefix, { base: [], permVariants: [] });
      const bucket = byPrefix.get(c.prefix);
      if (!c.variant) {
        bucket.base.push(c.token);
        continue;
      }
      // Child/descendant selectors ([&>...], [&_...]) target child elements,
      // not the same element — no cascade conflict possible here.
      if (c.variant.startsWith("[&>") || c.variant.startsWith("[&_")) continue;
      // Variant can be compound: `dark:hover:`, `md:dark:`. Split and check.
      const variantSegments = c.variant.split(":");
      const isAllState = variantSegments.every((v) => STATE_VARIANTS.has(v));
      if (isAllState) continue; // state-only → not a permanent conflict
      bucket.permVariants.push({ token: c.token, variant: c.variant });
    }
    for (const [prefix, { base, permVariants }] of byPrefix) {
      if (base.length === 0 || permVariants.length === 0) continue;
      // Filter out variants whose token matches a base token (verbose but not a conflict)
      const baseSet = new Set(base);
      const realConflicts = permVariants.filter((v) => !baseSet.has(v.token));
      if (realConflicts.length === 0) continue;
      const baseList = base.map((t) => `${prefix}-${t}`).join(" + ");
      const varList = realConflicts.map((v) => `${v.variant}:${prefix}-${v.token}`).join(" + ");
      findings.variantConflict.push({
        file: rel,
        line: lineNo,
        prefix,
        tokens: `${baseList}  vs  ${varList}`,
        snippet: className.length > 120 ? className.slice(0, 120) + "…" : className,
      });
    }

    // Check 6 : règle Google DESIGN.md « composite-only ». Tout font-X /
    // leading-X / tracking-X / text-{tailwind-size} contourne le composite typo.
    const rawTypos = rawTypoUtilities(className);
    for (const r of rawTypos) {
      findings.rawTypo.push({
        file: rel,
        line: lineNo,
        override: r.override,
        prop: r.prop,
        severity: r.severity,
        composite: r.composite,
      });
    }
  };
  let m;
  CLASSNAME_STR_RE.lastIndex = 0;
  while ((m = CLASSNAME_STR_RE.exec(content)) !== null) checkClassName(m);
  CLASSNAME_CN_RE.lastIndex = 0;
  while ((m = CLASSNAME_CN_RE.exec(content)) !== null) checkClassName(m);

  // Check 4 : ghost classes (editorial token names used as utility, but not
  // exposed via @theme — inert at runtime, killed by swap)
  for (const klass of INVALID_CLASSES) {
    const re = new RegExp(`\\b${klass}\\b`, "g");
    let mm;
    while ((mm = re.exec(content)) !== null) {
      const lineNo = content.slice(0, mm.index).split("\n").length;
      findings.invalid.push({ file: rel, line: lineNo, klass });
    }
  }
}

// Check 5 : CSS cascade collisions (compiled .next CSS).
// Classes intentionally multi-declared via `@layer utilities` override at the
// Typography token classes are dual-declared intentionally: Tailwind auto-generates
// text-* from @theme vars AND @layer base adds font-family on top (different props).
const KNOWN_MULTI_DECLARED = new Set([
  "text-display-lg", "text-display-md", 
  "text-title-xl", "text-title-md", "text-title-sm",
  "text-body-lg", "text-body", "text-body-sm",
  "text-caption", 
  "text-mono", "text-mono-sm",
]);
const compiledCssFiles = findCompiledCss();
if (compiledCssFiles.length > 0) {
  // Count INTRA-FILE. Turbopack splits compiled CSS across chunks and emits
  // the same utility in multiple chunks by design (one per importing layout)
  // — that is NOT a cascade collision, both chunks resolve to the same
  // declaration. A real collision only matters when the SAME chunk declares
  // the same class twice (which means two `@utility .X` / `@theme --color-X`
  // /  `@layer utilities { .X }` sources collide at compile time).
  const ruleRe = /^\s*\.(text-[a-z0-9-]+(?:\\\/\d+)?)\s*\{/gm;
  for (const file of compiledCssFiles) {
    const css = readFileSync(file, "utf8");
    const counts = new Map();
    let m;
    while ((m = ruleRe.exec(css)) !== null) {
      const cls = m[1];
      counts.set(cls, (counts.get(cls) ?? 0) + 1);
    }
    for (const [cls, n] of counts) {
      if (n <= 1) continue;
      if (KNOWN_MULTI_DECLARED.has(cls)) continue;
      // Opacity variants (text-X\/40) get duplicated by Tailwind v4 / Turbopack
      // because the same declaration is emitted at multiple usage sites.
      // Identical-content duplicates aren't real cascade collisions — the
      // last one just wins with the same rule. Skip these — only base-class
      // collisions matter (those signal two distinct sources fighting).
      if (cls.includes("\\/")) continue;
      findings.cssCollisions.push({
        class: `.${cls}`,
        count: n,
        file: relative(ROOT, file),
      });
    }
    ruleRe.lastIndex = 0;
  }
}

// ─── Check 9 : values written by hand ──────────────────────────────────────
// A palette, black or white class, a hex or rgb() colour, or a text size in
// brackets: every one of them belongs in DESIGN.md and globals.css.
const HAND_WRITTEN = [
  /(?<![a-z-])(?:text|bg|border(?:-[trblxyse])?|ring(?:-offset)?|fill|stroke|from|via|to|outline|divide|decoration|caret|accent|shadow)-(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}|white|black)(?![\w-])/,
  /-\[(?:#|rgb|hsl|oklch)/,
  // style={{ color: '#…' }}, borderTopColor: "…", and SVG fill="#…".
  /(?:[cC]olor|background)\s*:\s*['"`](?:#|rgb|hsl|oklch)/,
  /(?:fill|stroke|stopColor)=['"](?:#|rgb|hsl|oklch)/,
  // Either side of a ternary or a default.
  /(?:\?|:|\|\||\?\?)\s*['"`](?:#[0-9a-fA-F]{3,8}|rgba?\()/,
  /(?<![a-z-])text-\[(?:length:)?\d/,
];
// Files that cannot use the tokens.
const HAND_WRITTEN_SKIPPED = new Set([
  // Draws another product's mail window, in that product's colours.
  "src/components/landing/record/RecordPanes.tsx",
  "src/components/landing/record/MailRow.tsx",
  // Both are whole pages that must work without the stylesheet.
  "src/app/global-error.tsx",
  "src/app/api/digest/unsubscribe/route.ts",
]);
// Values that are right as they are, and only in that file.
const HAND_WRITTEN_ALLOWED = {
  // Google's logo, in Google's colours.
  "src/components/auth/GoogleIcon.tsx": /fill="#(?:4285F4|34A853|FBBC05|EA4335)"/g,
  // Over a picture or a video, or the veil behind a dialog: black in both themes.
  "src/components/summary/PlayBadge.tsx": /bg-black\/70|text-white/g,
  "src/components/feed/VideoPlayerDialog.tsx": /bg-black/g,
  "src/components/ui/dialog.tsx": /bg-black\/\d+/g,
  "src/components/ui/alert-dialog.tsx": /bg-black\/\d+/g,
};
for (const name of readdirSync(join(ROOT, "src"), { recursive: true })) {
  const file = `src/${String(name).replaceAll("\\", "/")}`;
  if (!/\.tsx?$/.test(file) || HAND_WRITTEN_SKIPPED.has(file)) continue;
  readFileSync(join(ROOT, file), "utf8").split("\n").forEach((line, i) => {
    const rest = HAND_WRITTEN_ALLOWED[file] ? line.replace(HAND_WRITTEN_ALLOWED[file], "") : line;
    if (HAND_WRITTEN.some((re) => re.test(rest))) {
      findings.handWritten.push({ file, line: i + 1, snippet: line.trim() });
    }
  });
}

// ─── Report ─────────────────────────────────────────────────────────────────
function section(title, items, render) {
  if (items.length === 0) return;
  console.log(`\n  ${title} — ${items.length} finding(s)`);
  for (const it of items) console.log("    " + render(it));
}

const total =
  findings.staticInline.length +
  findings.ternaryInline.length +
  findings.doublons.length +
  findings.variantConflict.length +
  findings.typoDoublons.length +
  findings.invalid.length +
  findings.cssCollisions.length +
  findings.rawTypo.length +
  findings.unquotedLineHeight.length +
  findings.handWritten.length +
  findings.spacingCollision.length;

if (total === 0) {
  console.log("\nDesign tokens audit: clean.\n");
  process.exit(0);
}

console.log(`\nDesign tokens audit: ${total} finding(s).`);

section("1. Inline color statique (à convertir en classe)",
  findings.staticInline,
  (it) => `${it.file}:${it.line}  ${it.snippet.slice(0, 120)}`);

section("2. Inline color ternaire (à convertir en cn() avec classes)",
  findings.ternaryInline,
  (it) => `${it.file}:${it.line}  ${it.snippet.slice(0, 120)}`);

section("3. Doublons de classes couleur (deux text-* couleur dans la même className)",
  findings.doublons,
  (it) => `${it.file}:${it.line}  [${it.tokens}]  "${it.snippet}"`);

section("3c. Conflit base + variant (cascade-risky après swap V2 — variant gagne en dark/hover/etc.)",
  findings.variantConflict,
  (it) => `${it.file}:${it.line}  ${it.tokens}  "${it.snippet}"`);

section("3b. Doublons de classes typo (deux text-* typo dans la même className — font-size collision)",
  findings.typoDoublons,
  (it) => `${it.file}:${it.line}  [${it.tokens}]  "${it.snippet}"`);

section("4. Ghost classes (token éditorial sans utility — remplacer par l'alias shadcn correspondant)",
  findings.invalid,
  (it) => `${it.file}:${it.line}  ${it.klass}`);

section("5. Collisions cascade dans le CSS compilé (deux .text-X { ... } dans le même chunk)",
  findings.cssCollisions,
  (it) => `${it.class} déclaré ${it.count}× dans ${it.file}`);

// Group rawTypo findings by severity for clearer report.
const compositeAdjacent = findings.rawTypo.filter((f) => f.severity === "composite-adjacent");
const loneSubProp = findings.rawTypo.filter((f) => f.severity === "lone");

section("6a. Sub-prop voisine d'un composite typo (composite gère déjà cette prop — supprimer la sub-prop ou changer de composite)",
  compositeAdjacent,
  (it) => `${it.file}:${it.line}  ${it.composite} + ${it.override}  (${it.prop} déjà géré)`);

section("6b. Sub-prop typo utilisée seule (Google DESIGN.md : la typo passe par un composite, pas par font-/leading-/tracking-/text-{taille})",
  loneSubProp,
  (it) => `${it.file}:${it.line}  ${it.override}  (${it.prop} — choisir un composite DESIGN.md)`);

section("7. lineHeight unitless non quoté dans DESIGN.md (le linter @google/design.md drop silencieusement les Numbers — quoter pour qu'il les parse)",
  findings.unquotedLineHeight,
  (it) => `DESIGN.md:${it.line}  ${it.snippet}  →  lineHeight: "${it.value}"`);

section("8. Noms spacing DESIGN.md qui collisionnent avec Tailwind containers (max-w-X casse au runtime — voir INSTALL.md D3)",
  findings.spacingCollision,
  (it) => `[${it.severity}] spacing.${it.token}  ${it.reason}`);

section("9. Colour or text size written by hand (use a token of DESIGN.md)",
  findings.handWritten,
  (it) => `${it.file}:${it.line}  ${it.snippet.slice(0, 120)}`);

if (compiledCssFiles.length === 0) {
  console.log("\n  Note : check 5 (collisions cascade CSS) ignoré — aucun CSS compilé trouvé dans .next/dev/static.");
  console.log("  Lancer `pnpm dev` une fois (Turbopack ou Webpack) pour générer la CSS et relancer l'audit.");
}

console.log("");
process.exit(1);
