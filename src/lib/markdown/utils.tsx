import type { Components } from 'react-markdown';
import { normalizeBulletDescription } from '@/lib/summary/normalize';

/**
 * Pre-process AI markdown into proper markdown lists with title/description separation.
 * Shared between FeedVideoCard dialog and PublicSummaryView.
 */
export function preprocessMarkdown(md: string): string {
  // Normalize line endings so line-based repairs are reliable.
  let result = md.replace(/\r\n/g, '\n');

  // 1. Convert Unicode bullets to markdown list items
  result = result.replace(/^\s*•\s+/gm, '- ');

  // 2. Repair orphan takeaway lines. Weaker models sometimes emit a
  //    "claim — evidence" takeaway without its leading "- " (and occasionally
  //    without the bold), so it renders glued to the previous bullet instead of
  //    as its own. Inside the bullet region (after the first bullet, before the
  //    trailing --- / TL;DR block), promote any such line to a proper bold
  //    bullet so every takeaway renders the same way.
  const CLAIM_DASH = /\s[–—]\s/; // en/em dash with surrounding spaces (never "---")
  const lines = result.split('\n');
  let seenBullet = false;
  let inTrailer = false;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (/^-{3,}$/.test(trimmed)) {
      inTrailer = true; // reached the TL;DR delimiter
      continue;
    }
    if (inTrailer) continue;
    if (/^[-*]\s+/.test(trimmed)) {
      seenBullet = true;
      continue;
    }
    if (seenBullet && trimmed.length > 0 && CLAIM_DASH.test(trimmed)) {
      lines[i] = /^\*\*.+?\*\*/.test(trimmed)
        ? `- ${trimmed}` // already bold, only the "- " was missing
        : trimmed.replace(/^(.+?)(\s[–—]\s)/, '- **$1**$2'); // wrap the claim in bold
    }
  }
  result = lines.join('\n');

  // 3. Split "- **Title** - description" into two paragraphs inside the list item
  //    and capitalize the first letter of the description
  result = result.replace(
    /^(-\s+\*\*.+?\*\*)\s*[-–—]\s+(.+)$/gm,
    (_m, title, desc) => {
      return `${title}\n\n  ${normalizeBulletDescription(desc)}`;
    }
  );

  // 4. Collapse doubled sentence-final periods ("concurrents.." -> "concurrents.")
  //    while preserving intentional ellipses ("à suivre...").
  result = result.replace(/([^.])\.\.(?=\s|$)/g, '$1.');

  return result;
}

/**
 * Custom markdown components for summary rendering.
 * Shared between FeedVideoCard dialog and PublicSummaryView.
 */
/**
 * Strip trailing incomplete markdown tokens for clean streaming display.
 * Applied only to the displayed string, not the accumulated buffer.
 */
export function sanitizeStreamingMarkdown(text: string): string {
  let result = text;

  // Strip trailing incomplete bold (odd number of ** pairs means one is unclosed)
  const boldMatches = result.match(/\*\*/g);
  if (boldMatches && boldMatches.length % 2 !== 0) {
    const lastIdx = result.lastIndexOf('**');
    result = result.slice(0, lastIdx) + result.slice(lastIdx + 2);
  }

  // Strip trailing incomplete italic (odd number of single * not part of **)
  const withoutBold = result.replace(/\*\*/g, '');
  const italicMatches = withoutBold.match(/\*/g);
  if (italicMatches && italicMatches.length % 2 !== 0) {
    const lastIdx = result.lastIndexOf('*');
    result = result.slice(0, lastIdx) + result.slice(lastIdx + 1);
  }

  // Strip trailing incomplete heading (# at end of string with no content after)
  result = result.replace(/\n#{1,3}\s*$/, '');

  // Strip trailing incomplete list item
  result = result.replace(/\n-\s*$/, '');

  return result;
}

export const mdComponents: Components = {
  h1: ({ children }) => (
    <h1 className="mt-xl mb-sm text-title-xl text-foreground">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-xl mb-xs text-title-xl text-foreground">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-lg mb-xs text-title-md text-foreground">{children}</h3>
  ),
  strong: ({ children }) => (
    <strong className="text-title-md text-foreground">{children}</strong>
  ),
  em: ({ children }) => <span>{children}</span>,
  // The introduction, a step above the points it announces.
  p: ({ children }) => <p className="text-body-xl text-pretty text-foreground">{children}</p>,
  // One point is a claim, then its evidence. The claim is set as a heading, so it
  // marks its own start: no bullet, and everything sits on one left edge. 8px
  // inside a point, 32 between two.
  ul: ({ children }) => <ul className="mt-xl space-y-xl">{children}</ul>,
  ol: ({ children }) => <ol className="mt-xl space-y-xl">{children}</ol>,
  li: ({ children }) => (
    <li className="text-body-lg text-pretty text-soft-foreground [&>p]:text-body-lg [&>p]:text-soft-foreground [&>p+p]:mt-xs [&>p:first-child>strong]:text-title-xl">
      {children}
    </li>
  ),
};
