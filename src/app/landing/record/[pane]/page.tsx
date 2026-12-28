import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import RecordStage from '@/components/landing/record/RecordStage';

/**
 * Film set for the landing clips. Not a product page: `scripts/record-landing.mjs`
 * is the only visitor, and what it captures becomes the video in `ProductShow`.
 *
 * Kept out of the sitemap and out of the index — it renders the product panes
 * with frozen fixtures, which would read as a real (and stale) feed to a crawler.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const PANES = ['feed', 'mail'] as const;

export function generateStaticParams() {
  return PANES.map((pane) => ({ pane }));
}

export default async function RecordPage({ params }: { params: Promise<{ pane: string }> }) {
  const { pane } = await params;
  if (pane !== 'feed' && pane !== 'mail') notFound();

  return <RecordStage pane={pane} />;
}
