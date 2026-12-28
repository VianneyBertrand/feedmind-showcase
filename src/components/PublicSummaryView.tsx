'use client';

import Link from 'next/link';
import { SITE_TEXT } from '@/components/frame/site';
import { SummaryHeader } from '@/components/summary/SummaryHeader';
import { Button } from '@/components/ui/button';
import { SummaryMarkdown } from '@/components/summary/SummaryMarkdown';
import type { Locale } from '@/lib/i18n/translations';
import { readingMinutes } from '../../convex/lib/readingTime';
import { translations } from '@/lib/i18n/translations';

interface PublicSummaryViewProps {
  title: string;
  creator: string;
  creatorAvatarUrl?: string | null;
  videoId: string;
  thumbnailUrl?: string | null;
  durationSeconds?: number | null;
  /** The summary body, or null when no row exists for this video. */
  summaryContent: string | null;
  locale?: Locale;
}

/**
 * The public summary page — the whole of it.
 *
 * There used to be a second component for the case where no summary was stored
 * yet, which regenerated one live in the reader's browser. Same URL, same button
 * in the email, but a different container, a different skeleton and a second
 * copy of the SSE reader: whether you saw the page as designed came down to
 * whether the 30-day cache had expired under you. Summaries no longer expire, so
 * the row is always there and the only remaining absence — a video whose
 * summarization failed — is a message, not a second page.
 */
export function PublicSummaryView({
  title,
  creator,
  creatorAvatarUrl,
  videoId,
  thumbnailUrl,
  durationSeconds,
  summaryContent,
  locale = 'en',
}: PublicSummaryViewProps) {
  const t = translations[locale].publicSummary;

  // The frame opts this whole route into the light palette (AppFrame): a summary
  // opened from an email is a document, and looks the same for everyone.
  return (
    <article className={`${SITE_TEXT} py-xl md:py-xxl`}>
      <SummaryHeader
        title={title}
        creator={creator}
        creatorAvatarUrl={creatorAvatarUrl ?? null}
        videoId={videoId}
        thumbnailUrl={thumbnailUrl ?? null}
        readingMinutes={summaryContent ? readingMinutes(summaryContent) : null}
        durationSeconds={durationSeconds ?? null}
        // eslint-disable-next-line jsx-a11y/heading-has-content -- the content arrives in `props`
        renderTitle={(props) => <h1 {...props} />}
      />

      <div className="mt-lg">
        {summaryContent ? (
          <SummaryMarkdown content={summaryContent} />
        ) : (
          <p className="text-body-lg text-muted-foreground">{t.unavailable}</p>
        )}
      </div>

      {/* A reader arriving from an email may have no account: no favorite and no
          export. Just the way in, and the source. */}
      <div className="mt-xxl flex flex-wrap gap-sm border-t border-border pt-lg">
        <Button asChild>
          <Link href="/">{t.createDigest}</Link>
        </Button>
        <Button asChild variant="outline">
          <a href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noopener noreferrer">
            {t.watchOnYoutube}
          </a>
        </Button>
      </div>
    </article>
  );
}
