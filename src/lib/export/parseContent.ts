import { normalizeBulletDescription } from '@/lib/summary/normalize';

/**
 * Parsing helpers shared by the PDF and Markdown exporters.
 *
 * The combined-format summary content produced by the summarizer is a short
 * narrative intro followed by a list of `- **claim** — evidence` bullets, and
 * (from the client paths) a trailing `--- / TL;DR` block appended by the prompt.
 *
 * These helpers turn that raw markdown into the same structure the in-app
 * summary modal renders (intro paragraph + title/description bullets), with the
 * duplicated trailing TL;DR removed — so exports match what users see on screen.
 */

/** Optional video metadata threaded from the caller into the exporters. */
export interface SummaryExportMeta {
  /** Video title — becomes the export heading. */
  title?: string;
  /** Creator/channel display name. */
  creatorName?: string;
  /** Creator avatar URL (may fail CORS; exporters degrade gracefully). */
  creatorThumbnail?: string | null;
}

/** A single takeaway: a bold claim and its supporting description. */
export interface ParsedBullet {
  title: string;
  description: string;
}

/** The modal-shaped view of a summary: an intro paragraph and its bullets. */
export interface ParsedSummaryContent {
  intro: string;
  bullets: ParsedBullet[];
}

/**
 * Remove the trailing `--- / TL;DR` block the prompt appends after the main
 * content. The delimiter is a line made only of hyphens; bullet separators use
 * an em/en dash (—/–), never three hyphens, so this never truncates a bullet.
 *
 * This is a second pass over content `parseSummaryResponse` already split at
 * write time, and it uses a different rule (line-anchored here, `lastIndexOf`
 * there). Removing it was tried and reverted: it is what keeps the TL;DR out of
 * exports for any row whose `content` still carries one, and the case it gets
 * wrong — a summary containing a mid-content horizontal rule — is one the
 * prompt explicitly forbids ("Do NOT add a horizontal rule (---)").
 */
export function stripTrailingTldr(content: string): string {
  const lines = content.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (/^\s*-{3,}\s*$/.test(lines[i]!)) {
      return lines.slice(0, i).join('\n').trim();
    }
  }
  return content.trim();
}

/** Match a markdown/unicode list item, capturing its body. */
const BULLET_RE = /^\s*[-*•]\s+(.+)$/;
/** Match a `**title** — description` bullet body. */
const TITLE_DESC_RE = /^\*\*(.+?)\*\*\s*[-–—:]\s*(.+)$/;

/** Strip inline bold markers from a fragment. */
function stripBold(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, '$1');
}

/**
 * Parse combined-format summary markdown into an intro paragraph and a list of
 * title/description bullets — the structure shown in the in-app summary modal.
 *
 * - The trailing `--- / TL;DR` block is dropped (deduplicated).
 * - Everything before the first bullet is the intro (multi-paragraph preserved).
 * - Bullets without a `**title** — desc` shape become title-only entries.
 * - Non-bullet lines after the first bullet extend the previous description.
 */
export function parseSummaryContent(content: string): ParsedSummaryContent {
  const cleaned = stripTrailingTldr(content);
  const lines = cleaned.split('\n');

  const introLines: string[] = [];
  const bullets: ParsedBullet[] = [];
  let seenBullet = false;

  for (const line of lines) {
    const bulletMatch = line.match(BULLET_RE);

    if (bulletMatch) {
      seenBullet = true;
      const body = bulletMatch[1]!.trim();
      const td = body.match(TITLE_DESC_RE);
      if (td) {
        bullets.push({
          title: td[1]!.trim(),
          description: normalizeBulletDescription(td[2]!),
        });
      } else {
        bullets.push({ title: stripBold(body).trim(), description: '' });
      }
      continue;
    }

    if (!seenBullet) {
      introLines.push(line);
    } else if (line.trim()) {
      // Continuation line for a wrapped bullet description.
      const last = bullets[bullets.length - 1];
      if (last) {
        const extra = normalizeBulletDescription(stripBold(line.trim()));
        last.description = last.description ? `${last.description} ${extra}` : extra;
      }
    }
  }

  return { intro: introLines.join('\n').trim(), bullets };
}
