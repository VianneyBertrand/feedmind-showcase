import { readFile } from 'node:fs/promises';
import { test as base, expect, type Page } from '@playwright/test';
import axe from 'axe-core';
import { translations, type Locale } from '../../src/lib/i18n/translations';

/** Every `dot.key` → text of a dictionary. */
function flatten(node: object, prefix = ''): Map<string, string> {
  const flat = new Map<string, string>();
  for (const [key, value] of Object.entries(node)) {
    if (typeof value === 'string') flat.set(prefix + key, value);
    else for (const [k, v] of flatten(value, `${prefix}${key}.`)) flat.set(k, v);
  }
  return flat;
}

const DICTIONARIES = { en: flatten(translations.en), fr: flatten(translations.fr) };

/** Texts that exist in the other language only, long enough to be unambiguous. */
function foreignTexts(locale: Locale): string[] {
  const own = new Set(DICTIONARIES[locale].values());
  const other = DICTIONARIES[locale === 'fr' ? 'en' : 'fr'];
  return [...other.values()].filter((text) => text.length > 8 && !text.includes('{') && !own.has(text));
}

const PLACEHOLDER = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360">
  <rect width="480" height="360" fill="#7a86a8"/></svg>`;

/** The pages load the same way everywhere: no YouTube image, no Sentry, no design overlay. */
async function isolate(page: Page) {
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (route) =>
    route.request().resourceType() === 'image'
      ? route.fulfill({ contentType: 'image/svg+xml', body: PLACEHOLDER })
      : route.abort()
  );
  await page.route(/\/monitoring(\?|$)|localhost:3030/, (route) => route.abort());
}

interface Harness {
  lang: Locale;
  isPhone: boolean;
  /** Dictionary text in the language of the current project. */
  t: (key: string) => string;
  /** Looks at the screen as it stands, then saves a capture of it. */
  look: (name: string, options?: { anyLanguage?: boolean; email?: boolean }) => Promise<void>;
  /** Console messages a test provokes on purpose. */
  allow: (message: RegExp) => void;
}

// `provide` is Playwright's `use`, renamed: ESLint takes that word for a React hook.
export const test = base.extend<Harness>({
  lang: async ({ locale }, provide) => provide(locale?.startsWith('fr') ? 'fr' : 'en'),
  isPhone: async ({ viewport }, provide) => provide((viewport?.width ?? 0) < 768),
  t: async ({ lang }, provide) =>
    provide((key) => {
      const text = DICTIONARIES[lang].get(key);
      if (!text) throw new Error(`No ${lang} text for "${key}": was the key renamed?`);
      return text;
    }),
  look: async ({ page, lang }, provide, info) => {
    await provide(async (name, { anyLanguage = false, email = false } = {}) => {
      await page.screenshot({
        path: `${process.env.VERIFY_OUT}/captures/${name}-${info.project.name}.png`,
        fullPage: true,
        caret: 'initial', // hiding it edits the inputs, which React reports if it is still loading
      });
      const problems = await page.evaluate(inspect, {
        keys: [...DICTIONARIES[lang].keys()],
        foreign: anyLanguage ? [] : foreignTexts(lang),
      });
      problems.push(...(await accessibility(page, email)), ...(await atEveryWidth(page)));
      expect.soft(problems, `${name} (${info.project.name})`).toEqual([]);
    });
  },
  // Listens from the first page to the last: an error counts wherever it happens.
  allow: [
    async ({ page }, provide, info) => {
      // Requests cut by `isolate`, and a warning React only prints in development
      // when the 404 page renders the root layout, and its theme script, again.
      const allowed = [/net::ERR_FAILED/, /Encountered a script tag while rendering React component/];
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(`Uncaught: ${err.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      await isolate(page);
      await provide((message) => allowed.push(message));
      const unexpected = errors.filter((text) => !allowed.some((rule) => rule.test(text)));
      expect.soft(unexpected, `console errors (${info.project.name})`).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** The widths the front-end rules name, from the smallest phone to a large laptop. */
const WIDTHS = [320, 768, 1024, 1440];

async function atEveryWidth(page: Page): Promise<string[]> {
  const own = page.viewportSize();
  if (!own) return [];
  const problems: string[] = [];
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: own.height });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (over > 0) problems.push(`at ${width} px the page is wider than the screen by ${over} px`);
  }
  await page.setViewportSize(own);
  return problems;
}

/** An email is a letter, not a page: it has no landmarks and need not open on a title. */
const PAGE_ONLY_RULES = Object.fromEntries(
  ['landmark-one-main', 'page-has-heading-one', 'region'].map((rule) => [rule, { enabled: false }])
);

/** axe on the whole page, as it is: the stories only see components one at a time. */
async function accessibility(page: Page, email: boolean): Promise<string[]> {
  // Through `evaluate`: the site's security policy refuses an added script tag.
  // Next's development overlay is not the site, and its hidden links confuse the skip-link rule.
  await page.evaluate(() => document.querySelectorAll('nextjs-portal').forEach((el) => el.remove()));
  await page.evaluate(axe.source);
  return page.evaluate(async (rules) => {
    const { axe } = window as unknown as { axe: typeof import('axe-core') };
    const { violations } = await axe.run(document, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
      rules,
    });
    return violations.map(
      (v) => `axe ${v.id}: ${v.help} (${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')})`
    );
  }, email ? PAGE_ONLY_RULES : {});
}

/** The link of an email: without an email key, Convex writes the newest last in its log instead of sending it. */
export async function loggedLink(email: 'Magic Link' | 'Verify Email', address: string, count = 1): Promise<string> {
  let links: string[] = [];
  await expect(async () => {
    const log = await readFile(`${process.env.VERIFY_OUT}/convex.log`, 'utf8');
    links = log.split(`[${email}] ${address}: `).slice(1).map((rest) => rest.match(/^[^\s'"]+/)?.[0] ?? '');
    expect(links.length).toBeGreaterThanOrEqual(count);
  }).toPass({ timeout: 15_000 });
  return links[links.length - 1];
}

/** Runs in the page. Returns what a visitor, or a screen reader, should never meet. */
function inspect({ keys, foreign }: { keys: string[]; foreign: string[] }): string[] {
  const problems: string[] = [];
  const { scrollWidth, clientWidth } = document.documentElement;
  if (scrollWidth > clientWidth) problems.push(`page wider than the screen by ${scrollWidth - clientWidth} px`);

  for (const img of document.images) {
    if (img.complete && img.naturalWidth === 0) problems.push(`broken image: ${img.currentSrc || img.src}`);
  }

  for (const el of document.querySelectorAll('[data-slot="select-value"]')) {
    if (el.scrollWidth > el.clientWidth) problems.push(`value cut off in a select: "${el.textContent}"`);
  }

  const texts = new Set<string>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const { parentElement, textContent } = walker.currentNode;
    if (!parentElement?.closest('script, style, noscript')) texts.add((textContent ?? '').trim());
  }
  for (const el of document.querySelectorAll('[aria-label], [placeholder], [title], [alt]')) {
    for (const name of ['aria-label', 'placeholder', 'title', 'alt']) texts.add((el.getAttribute(name) ?? '').trim());
  }

  const keySet = new Set(keys);
  const foreignSet = new Set(foreign);
  for (const text of texts) {
    // `\u00e9` typed in JSX text is shown as is: only a JavaScript string decodes it.
    const code = text.match(/\\u[0-9a-f]{4}/i);
    if (code) problems.push(`raw character code ${code[0]} in: "${text.slice(0, 60)}"`);
    if (foreignSet.has(text)) problems.push(`text in the other language: "${text}"`);
    for (const word of text.split(/\s+/)) {
      if (keySet.has(word) && word.includes('.')) problems.push(`translation key instead of its text: "${word}"`);
    }
  }
  return problems;
}
