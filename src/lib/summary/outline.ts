/**
 * A stored summary, split into its introduction and its key points.
 *
 * The body is markdown: a paragraph, then one bullet per point,
 * "- **the claim** — the evidence". Lines that are not a bullet are the
 * introduction; the bullets keep their markdown, so any subset can be handed
 * back to `SummaryMarkdown`.
 */
export interface SummaryOutline {
  intro: string;
  points: { claim: string; markdown: string }[];
}

export function outlineOf(content: string): SummaryOutline {
  const intro: string[] = [];
  const points: SummaryOutline['points'] = [];
  for (const line of content.split('\n')) {
    const claim = line.match(/^- \*\*(.+?)\*\*/)?.[1];
    if (claim) points.push({ claim, markdown: line });
    else if (points.length === 0 && line.trim()) intro.push(line.trim());
  }
  return { intro: intro.join('\n\n'), points };
}
