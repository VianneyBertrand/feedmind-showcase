'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import Image from 'next/image';

import { SummaryHeader } from '@/components/summary/SummaryHeader';
import { SummaryMarkdown } from '@/components/summary/SummaryMarkdown';
import { LANDING_CONTAINER } from '@/components/landing/container';
import { getLandingShot } from '@/components/landing/landing-fixtures';
import { FREE_MAX_CREATORS } from '@/lib/config/popular-creators';
import { formatVideoLength } from '@/lib/feed/time';
import { glue } from '@/lib/feed/typography';
import { useTranslation } from '@/lib/i18n/context';
import { outlineOf } from '@/lib/summary/outline';

const POINTS_SHOWN = 2;

/**
 * Ink width of the headline in ems (Schibsted Grotesk 700, -0.045em), so it
 * runs exactly as wide as the time bar under it. Measure again if the words
 * change.
 */
const HEADLINE_EMS = { fr: 5.49, en: 6.55 };

/**
 * The promise, then its proof: a real video and the summary that replaces it.
 * The summary is the app's own reader, cut to its first points; the video is
 * not repeated in it, because it is behind.
 *
 * The bar under the title is the same one every tile of the product carries:
 * the full width is this video, the coloured part the time its summary takes.
 * At this size it does the work of the headline figure a landing usually
 * prints, and it is measured, not claimed.
 */
export default function Hero() {
  const { t, locale } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const { video, intro, points } = useMemo(() => {
    const shot = getLandingShot(locale === 'fr' ? 'fr' : 'en');
    const first = shot.videos[0];
    return { video: first, ...outlineOf(shot.summaries[first.video_id].content) };
  }, [locale]);

  const reading = video.reading_minutes ?? 1;
  const seconds = video.duration_seconds ?? 0;
  const length = formatVideoLength(seconds, locale);
  const shown = expanded ? points : points.slice(0, POINTS_SHOWN);

  return (
    <section className={LANDING_CONTAINER}>
      <div className="@container mt-lg md:mt-xl">
        <h1
          className="-ml-[0.069em] whitespace-nowrap text-hero text-foreground"
          style={{ '--hero-ems': HEADLINE_EMS[locale === 'fr' ? 'fr' : 'en'] } as CSSProperties}
        >
          {t('landing.hero.headline')}
        </h1>
      </div>

      <div aria-hidden="true" className="mt-lg h-1.5 overflow-hidden rounded-full bg-time-track">
        <div
          className="h-full origin-left rounded-full bg-time motion-safe:animate-[grow-x_900ms_cubic-bezier(0.23,1,0.32,1)_200ms_both]"
          style={{ width: `${(reading * 6000) / seconds}%` }}
        />
      </div>
      <p className="mt-xs flex justify-between gap-md text-body-lg">
        <span className="text-title-md text-time">{t('landing.hero.reading', { count: reading })}</span>
        <span className="text-muted-foreground">{t('landing.hero.video', { duration: length })}</span>
      </p>

      <div className="mt-xl grid gap-lg lg:grid-cols-12 lg:gap-xl">
        <p className="max-w-[34em] text-body-xl text-foreground lg:col-span-7">{t('landing.hero.body')}</p>
        <div className="lg:col-span-5">
          <div className="flex flex-col gap-sm sm:flex-row">
            <Link
              href="/signup"
              className="inline-flex h-12 items-center justify-center rounded-lg bg-primary px-lg text-title-md text-primary-foreground transition-[filter] duration-normal hover:brightness-110"
            >
              {t('landing.hero.cta')}
            </Link>
            <Link
              href="/demo"
              className="inline-flex h-12 items-center justify-center rounded-lg border border-time-track px-lg text-title-md text-foreground transition-colors duration-normal hover:bg-card"
            >
              {t('landing.hero.demoCta')}
            </Link>
          </div>
          <p className="mt-sm text-body text-muted-foreground">
            {t('landing.hero.freeNote', { count: FREE_MAX_CREATORS })}
          </p>
        </div>
      </div>

      <div className="mt-xxl grid lg:grid-cols-12 lg:gap-x-xl">
        <Image
          src={`https://i.ytimg.com/vi/${video.video_id}/hq720.jpg`}
          alt=""
          width={1280}
          height={720}
          priority
          unoptimized
          className="aspect-video w-full rounded-xl object-cover lg:col-span-9 lg:col-start-1 lg:row-start-1"
        />
        <article data-theme="light" className="relative z-10 mx-sm -mt-xxl rounded-xl bg-background p-lg text-foreground lg:col-span-6 lg:col-start-7 lg:row-start-1 lg:mx-0 lg:mt-xl lg:self-start lg:p-xl">
          <SummaryHeader
            title={video.title}
            creator={video.channel_name}
            creatorAvatarUrl={video.channel_thumbnail}
            videoId={video.video_id}
            thumbnailUrl={video.thumbnail_url}
            readingMinutes={video.reading_minutes}
            durationSeconds={video.duration_seconds}
            showVideo={false}
            // eslint-disable-next-line jsx-a11y/heading-has-content -- the content arrives in `props`
            renderTitle={(props) => <h2 {...props} />}
          />
          <div className="mt-lg">
            <SummaryMarkdown content={glue([intro, ...shown.map((p) => p.markdown)].join('\n\n'))} />
          </div>
          {shown.length < points.length && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="-mb-sm mt-md flex min-h-11 w-full items-center border-t border-border pt-xs text-left text-title-sm text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              {t('landing.morePoints', { count: points.length - shown.length })}
            </button>
          )}
        </article>
      </div>
    </section>
  );
}
