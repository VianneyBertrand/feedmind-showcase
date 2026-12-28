import type { Summary } from '@/types';
import { parseSummaryContent, type SummaryExportMeta } from './parseContent';

/**
 * Format a Summary into downloadable Markdown that mirrors the in-app modal:
 * the video title, an optional creator line, the narrative intro, then each
 * takeaway as a bold title with its description. No generic headers, no
 * duplicated TL;DR; a discreet FeedMind footer for branding parity with copy.
 */
export function formatSummaryAsMarkdown(
  summary: Summary,
  meta?: SummaryExportMeta,
): string {
  const videoUrl = `https://youtube.com/watch?v=${summary.videoId}`;
  const date = summary.generatedAt.split('T')[0] ?? summary.generatedAt;

  const lines: string[] = [];

  // Heading — video title (fallback keeps older bulk exports readable).
  lines.push(`# ${meta?.title?.trim() || 'YouTube Video Summary'}`);
  lines.push('');

  const creatorName = meta?.creatorName?.trim();
  if (creatorName) {
    lines.push(`_${creatorName}_`);
    lines.push('');
  }

  const { intro, bullets } = parseSummaryContent(summary.content);
  if (intro) {
    lines.push(intro);
    lines.push('');
  }
  for (const bullet of bullets) {
    lines.push(`- **${bullet.title}**`);
    if (bullet.description) {
      lines.push(`  ${bullet.description}`);
    }
    lines.push('');
  }

  // Discreet footer — branding + provenance.
  lines.push('---');
  lines.push('');
  lines.push(`FeedMind · ${date} · ${videoUrl}`);

  return lines.join('\n');
}
