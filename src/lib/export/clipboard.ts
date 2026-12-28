import type { Summary } from '@/types';
import { formatSummaryAsMarkdown } from './markdown';
import type { SummaryExportMeta } from './parseContent';

/**
 * Strip markdown formatting for plain-text clipboard output.
 */
function stripMarkdown(text: string): string {
  return text
    .replace(/^#{1,6}\s+/gm, '')          // headers
    .replace(/\*\*(.+?)\*\*/g, '$1')      // bold
    .replace(/\*(.+?)\*/g, '$1')          // italic
    .replace(/^- /gm, '- ')               // keep list dashes
    .replace(/^\s*---\s*$/gm, '')          // horizontal rules
    .replace(/\n{3,}/g, '\n\n');           // collapse extra blank lines
}

/**
 * Copy summary to clipboard as clean plain text.
 * Returns true on success, false on failure.
 */
export async function copySummaryToClipboard(
  summary: Summary,
  meta?: SummaryExportMeta,
): Promise<boolean> {
  try {
    const markdown = formatSummaryAsMarkdown(summary, meta);
    const plainText = stripMarkdown(markdown);
    await navigator.clipboard.writeText(plainText);
    return true;
  } catch {
    // Clipboard denied (unfocused document, permissions): reported to the
    // caller as `false`; deciding what the user sees is the caller's job.
    return false;
  }
}
