#!/usr/bin/env node
/**
 * Sync DESIGN.md token values into src/app/globals.css.
 *
 * Parses YAML front matter and rewrites:
 *   - colors: / colors-dark: → :root { } / .dark { }
 *   - spacing:               → @theme inline { --spacing-X }
 *   - typography:            → @theme inline { --text-* } vars
 *                              (fontSize, lineHeight, letterSpacing, fontWeight)
 *
 * Used as the --on-save hook of designmd-live v2.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const DESIGN_MD = path.join(ROOT, "DESIGN.md");
const GLOBALS_CSS = path.join(ROOT, "src/app/globals.css");

function extractFrontMatter(raw) {
  const m = raw.match(/^---\s*\n([\s\S]*?)\n---\s*(?:\n|$)/);
  return m ? m[1] : null;
}

/**
 * Parse the typography: block from DESIGN.md front matter.
 * Returns Map<tokenName, { fontSize?, lineHeight?, letterSpacing?, fontWeight? }>
 */
function parseTypographyBlock(raw) {
  const fm = extractFrontMatter(raw);
  if (!fm) return new Map();

  const lines = fm.split("\n");
  const startIdx = lines.findIndex((l) => /^typography\s*:\s*$/.test(l));
  if (startIdx < 0) return new Map();

  const tokens = new Map();
  let currentToken = null;
  let tokenIndent = null;

  for (let i = startIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "" || line.trimStart().startsWith("#")) continue;
    if (!/^\s/.test(line)) break;

    const indent = line.match(/^(\s*)/)[1].length;
    if (tokenIndent === null) tokenIndent = indent;

    if (indent === tokenIndent) {
      const m = line.match(/^\s+([A-Za-z][\w-]*)\s*:/);
      if (m) { currentToken = m[1]; tokens.set(currentToken, {}); }
    } else if (currentToken && indent > tokenIndent) {
      const m = line.match(/^\s+([A-Za-z][\w-]*)\s*:\s*(.+?)(?:\s+#.*)?$/);
      if (!m) continue;
      const val = m[2].trim().replace(/^["']|["']$/g, "").trim();
      tokens.get(currentToken)[m[1]] = val;
    }
  }
  return tokens;
}

/** Ensure a fontSize value has a px unit. */
function normalizeFontSize(v) {
  return /^-?\d+(\.\d+)?$/.test(v) ? `${v}px` : v;
}

/**
 * Rewrite @theme inline typography vars. Only patches vars that already exist.
 */
function rewriteTypography(css, tokens) {
  let updated = 0;
  for (const [name, props] of tokens) {
    function patch(varName, value) {
      const escaped = varName.replace(/-/g, "\\-");
      const re = new RegExp(`(${escaped}:\\s*)[^;]+(;)`);
      const before = css;
      css = css.replace(re, `$1${value}$2`);
      if (css !== before) updated++;
    }
    if (props.fontSize) patch(`--text-${name}`, normalizeFontSize(props.fontSize));
    if (props.lineHeight) patch(`--text-${name}--line-height`, props.lineHeight);
    if (props.letterSpacing) patch(`--text-${name}--letter-spacing`, props.letterSpacing);
    if (props.fontWeight) patch(`--text-${name}--font-weight`, props.fontWeight);
  }
  return { css, updated };
}

function parseFlatBlock(raw, blockName) {
  // Match `blockName:` followed by indented `key: value` lines, until next top-level key.
  const re = new RegExp(`^${blockName}:\\s*\\n((?:\\s+.*\\n)+)`, "m");
  const m = raw.match(re);
  if (!m) return {};
  const body = m[1];
  const out = {};
  // Key: either quoted hex "#abc" or bare value like "16px" or "page-top".
  const lineRe = /^\s+([a-z][\w-]*):\s*(?:"([^"]+)"|([^\s#]+))/gm;
  let line;
  while ((line = lineRe.exec(body))) {
    out[line[1]] = (line[2] ?? line[3]).trim();
  }
  return out;
}

function rewriteBlockDeclarations(css, blockHeader, values, varPrefix = "") {
  const startIdx = css.indexOf(blockHeader);
  if (startIdx === -1) throw new Error(`Block not found: ${blockHeader}`);
  let depth = 0;
  let i = startIdx + blockHeader.length;
  while (i < css.length) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}") {
      if (depth === 0) break;
      depth--;
    }
    i++;
  }
  const block = css.slice(startIdx, i);
  const after = css.slice(i);

  let updated = 0;
  let replaced = block;
  for (const [name, value] of Object.entries(values)) {
    const cssName = `${varPrefix}${name}`;
    const declRe = new RegExp(
      `(--${cssName.replace(/-/g, "\\-")}:\\s*)[^;]+(;)`,
      "g",
    );
    const before = replaced;
    replaced = replaced.replace(declRe, `$1${value}$2`);
    if (replaced !== before) updated++;
  }
  return { css: css.slice(0, startIdx) + replaced + after, updated };
}

const raw = fs.readFileSync(DESIGN_MD, "utf8");
let css = fs.readFileSync(GLOBALS_CSS, "utf8");

// Colors: 1:1 name match between DESIGN.md and globals.css :root + .dark.
const colors = parseFlatBlock(raw, "colors");
// Feedmind has dark mode values in :root.dark notation — they live in a
// separate `.dark` block of globals.css. Currently dark values are not
// duplicated in DESIGN.md YAML (they appear in prose tables). If/when a
// `colors-dark:` block is added to DESIGN.md, this script will pick it up.
const colorsDark = parseFlatBlock(raw, "colors-dark");

// Spacing: --spacing-X in @theme inline.
const spacing = parseFlatBlock(raw, "spacing");

const typo = parseTypographyBlock(raw);
console.log(
  `Parsed: ${Object.keys(colors).length} colors, ${Object.keys(colorsDark).length} dark, ${Object.keys(spacing).length} spacing, ${typo.size} typography`,
);

let totalUpdated = 0;
if (Object.keys(colors).length > 0) {
  const r = rewriteBlockDeclarations(css, "[data-theme=\"light\"] {", colors);
  css = r.css;
  totalUpdated += r.updated;
  console.log(`  :root colors → ${r.updated} updates`);
}
if (Object.keys(colorsDark).length > 0) {
  const r = rewriteBlockDeclarations(css, ".dark {", colorsDark);
  css = r.css;
  totalUpdated += r.updated;
  console.log(`  .dark colors → ${r.updated} updates`);
}
if (Object.keys(spacing).length > 0) {
  const r = rewriteBlockDeclarations(css, "@theme inline {", spacing, "spacing-");
  css = r.css;
  totalUpdated += r.updated;
  console.log(`  @theme inline spacing → ${r.updated} updates`);
}
if (typo.size > 0) {
  const r = rewriteTypography(css, typo);
  css = r.css;
  totalUpdated += r.updated;
  console.log(`  typography vars → ${r.updated} updates`);
}

fs.writeFileSync(GLOBALS_CSS, css);
console.log(`Done. Total ${totalUpdated} declarations updated.`);
