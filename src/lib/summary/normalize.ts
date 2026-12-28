/**
 * Bullet-description normalization, shared by every surface that renders a
 * summary.
 *
 * The screen (`preprocessMarkdown`) and the exports (`parseSummaryContent`)
 * each carried their own copy, and the export copy's comment claimed to
 * "mirror" the screen's. It didn't: the export accepted `…` as terminal
 * punctuation and the screen did not, so a bullet ending in an ellipsis came
 * out as "Il cite sa facture…." on screen and "Il cite sa facture…" in the PDF.
 *
 * One function now, and the ellipsis is terminal punctuation — appending a
 * period after one is simply wrong.
 */

/** Punctuation that already ends a sentence. `…` is one character (U+2026). */
const TERMINAL_PUNCTUATION = /[.!?…]$/;

/**
 * Capitalizes the first letter and guarantees terminal punctuation.
 *
 * Note it does not trim: the screen path feeds it a fragment captured mid-regex
 * where leading whitespace is already consumed, so trimming here would be a
 * silent behaviour change for one caller and a no-op for the other.
 */
export function normalizeBulletDescription(description: string): string {
  const capitalized = description.charAt(0).toUpperCase() + description.slice(1);
  return TERMINAL_PUNCTUATION.test(capitalized) ? capitalized : `${capitalized}.`;
}
