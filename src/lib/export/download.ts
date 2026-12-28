/**
 * Generate a standardized filename for summary exports.
 * Format: summary-{videoId}-{YYYY-MM-DD}.{ext}
 */
export function generateFilename(videoId: string, extension: string): string {
  const date = new Date().toISOString().split('T')[0];
  return `summary-${videoId}-${date}.${extension}`;
}

/**
 * Trigger a file download in the browser by creating a temporary
 * anchor element with an object URL.
 */
export function downloadAsFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();

  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
