import { jsPDF } from 'jspdf';
import type { Summary } from '@/types';
import { generateFilename } from './download';
import {
  parseSummaryContent,
  type ParsedBullet,
  type SummaryExportMeta,
} from './parseContent';

const MARGIN = 20;
const PAGE_WIDTH = 210; // A4 width in mm
const PAGE_HEIGHT = 297; // A4 height in mm
const CONTENT_WIDTH = PAGE_WIDTH - 2 * MARGIN;
const FOOTER_Y = PAGE_HEIGHT - 12;
const BOTTOM_LIMIT = PAGE_HEIGHT - MARGIN;

const AVATAR_MM = 8; // avatar diameter

const COLORS = {
  ink: [23, 23, 23] as const,
  gray: [110, 110, 110] as const,
  faint: [150, 150, 150] as const,
};

/**
 * Add a new page if the current Y position exceeds the safe area.
 * Returns the (possibly reset) Y position.
 */
function ensureSpace(doc: jsPDF, y: number, needed: number): number {
  if (y + needed > BOTTOM_LIMIT) {
    doc.addPage();
    return MARGIN;
  }
  return y;
}

/**
 * Render wrapped text, breaking pages without splitting a line. Returns the
 * final Y position.
 */
function renderWrappedText(
  doc: jsPDF,
  text: string,
  startY: number,
  lineHeight: number,
): number {
  const lines = doc.splitTextToSize(text, CONTENT_WIDTH) as string[];
  let y = startY;
  for (const line of lines) {
    y = ensureSpace(doc, y, lineHeight);
    doc.text(line, MARGIN, y);
    y += lineHeight;
  }
  return y;
}

/**
 * Fetch an image URL and convert it to a data URL for jsPDF.addImage.
 * Returns null on any failure (CORS, network, decode) — callers degrade to
 * showing no avatar.
 */
async function fetchImageDataUrl(
  url: string,
): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('read failed'));
      reader.readAsDataURL(blob);
    });
    const format = blob.type.includes('png') ? 'PNG' : 'JPEG';
    return { dataUrl, format };
  } catch {
    // CORS-blocked or dead avatar URL: the PDF is drawn without the avatar.
    return null;
  }
}

/**
 * Draw an image clipped to a circle. Uses jsPDF's compat-mode path composition
 * (null-styled circle → clip → discardPath → addImage). Throws are caught by
 * the caller, which then falls back to no avatar.
 */
function drawCircularAvatar(
  doc: jsPDF,
  dataUrl: string,
  format: 'PNG' | 'JPEG',
  x: number,
  y: number,
  size: number,
): void {
  const r = size / 2;
  doc.saveGraphicsState();
  doc.circle(x + r, y + r, r, null);
  doc.clip();
  doc.discardPath();
  doc.addImage(dataUrl, format, x, y, size, size);
  doc.restoreGraphicsState();
}

/** Render one takeaway: bold title line(s) + description below in gray. */
function renderBullet(doc: jsPDF, bullet: ParsedBullet, startY: number): number {
  let y = startY;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.ink);
  y = renderWrappedText(doc, bullet.title, y, 6);

  if (bullet.description) {
    y += 1;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.gray);
    y = renderWrappedText(doc, bullet.description, y, 5);
  }

  return y + 5;
}

/** Draw the discreet footer on every page: FeedMind · date · video URL. */
function renderFooters(doc: jsPDF, date: string, videoUrl: string): void {
  const total = doc.getNumberOfPages();
  const label = `FeedMind · ${date} · ${videoUrl}`;
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.faint);
    doc.text(label, MARGIN, FOOTER_Y);
  }
}

/**
 * Generate and download a PDF that mirrors the in-app summary modal: the video
 * title, a creator line (round avatar + name), the narrative intro, then each
 * takeaway with a bold title and its description. No generic headers, no
 * duplicated TL;DR, discreet FeedMind footer.
 */
export async function downloadSummaryAsPdf(
  summary: Summary,
  meta?: SummaryExportMeta,
): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = MARGIN;

  const videoUrl = `https://youtube.com/watch?v=${summary.videoId}`;
  const date = summary.generatedAt.split('T')[0] ?? summary.generatedAt;
  const title = meta?.title?.trim() || 'YouTube Video Summary';
  const creatorName = meta?.creatorName?.trim();

  // Title — bold, generous size, clean wrapping.
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...COLORS.ink);
  const titleLines = doc.splitTextToSize(title, CONTENT_WIDTH) as string[];
  for (const line of titleLines) {
    doc.text(line, MARGIN, y);
    y += 9;
  }
  y += 1;

  // Creator line — round avatar (best-effort) + name in gray.
  if (creatorName) {
    const avatar = meta?.creatorThumbnail
      ? await fetchImageDataUrl(meta.creatorThumbnail)
      : null;

    let textX = MARGIN;
    let baselineY = y + 4;
    if (avatar) {
      try {
        drawCircularAvatar(doc, avatar.dataUrl, avatar.format, MARGIN, y, AVATAR_MM);
        textX = MARGIN + AVATAR_MM + 3;
        baselineY = y + AVATAR_MM / 2 + 1.5;
      } catch {
        // jsPDF rejected the image data: fall back to the no-avatar layout.
        textX = MARGIN;
        baselineY = y + 4;
      }
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(...COLORS.gray);
    doc.text(creatorName, textX, baselineY);
    y += AVATAR_MM + 6;
  } else {
    y += 4;
  }

  // Body — intro paragraph(s), then takeaway bullets.
  const { intro, bullets }: { intro: string; bullets: ParsedBullet[] } =
    parseSummaryContent(summary.content);

  doc.setTextColor(...COLORS.ink);

  if (intro) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    for (const paragraph of intro.split(/\n{2,}/)) {
      y = renderWrappedText(doc, paragraph.trim(), y, 5.5);
      y += 4;
    }
    y += 2;
  }

  for (const bullet of bullets) {
    y = ensureSpace(doc, y, 12);
    y = renderBullet(doc, bullet, y);
  }

  renderFooters(doc, date, videoUrl);

  doc.save(generateFilename(summary.videoId, 'pdf'));
}
