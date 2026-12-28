'use client';

import { useMemo, useRef, useState } from 'react';

import { t as emailText } from '../../../../emails/i18n';
import { ChannelAvatar } from '@/components/summary/ChannelAvatar';
import { SummaryHeader } from '@/components/summary/SummaryHeader';
import { SummaryMarkdown } from '@/components/summary/SummaryMarkdown';
import { LANDING_CONTAINER } from '@/components/landing/container';
import { getLandingShot } from '@/components/landing/landing-fixtures';
import { formatVideoLength } from '@/lib/feed/time';
import { glue } from '@/lib/feed/typography';
import { useTranslation } from '@/lib/i18n/context';
import { outlineOf } from '@/lib/summary/outline';
import { cn } from '@/lib/utils';

const POINTS_SHOWN = 3;

/**
 * The mail, and the page a click in it opens, on screen together.
 *
 * It is not a picture: each "read the full summary" button opens that video's
 * page, next to the mail (below it on a phone). The line ties the pressed
 * button to the page, so the link between the two reads before any click.
 *
 * What FeedMind really sends and shows, cut to the first points: the mail follows
 * `emails/digest.tsx` line by line, and the page is made of the components of
 * `PublicSummaryView`. Change one of them and this section must follow.
 */
export default function MorningMail() {
  const { t, locale } = useTranslation();
  const lang = locale === 'fr' ? 'fr' : 'en';
  const shot = useMemo(() => getLandingShot(lang), [lang]);
  // The hero already tells the first video.
  const videos = shot.videos.slice(1, 3);
  const strings = emailText[lang];

  // The last one: its button is the closest to the page on a phone.
  const [active, setActive] = useState(videos.length - 1);
  const [expanded, setExpanded] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);

  const video = videos[active];
  const { intro, points } = outlineOf(shot.summaries[video.video_id].content);
  const shown = expanded ? points : points.slice(0, POINTS_SHOWN);

  const open = (index: number) => {
    setActive(index);
    setExpanded(false);
    // One column: the page opens below the fold, so go to it.
    if (!window.matchMedia('(min-width: 1024px)').matches) {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      pageRef.current?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    }
  };

  return (
    <section className={cn(LANDING_CONTAINER, 'pt-page-top lg:pt-40')}>
      <h2 className="text-section text-balance text-foreground">{t('landing.mail.title')}</h2>
      <p className="mt-md max-w-[36em] text-body-xl text-pretty text-muted-foreground">{t('landing.mail.body')}</p>

      <div className="mt-xl grid lg:mt-xxl lg:grid-cols-2 lg:gap-x-xxl">
        {/* ── The mail ── */}
        <div data-theme="light" className="self-start rounded-xl bg-background px-md text-foreground sm:px-xl">
          <div className="flex items-center gap-sm py-md sm:py-lg">
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary font-sora text-title-md text-primary-foreground"
            >
              f
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-title-md text-foreground">{strings.subject(videos.length)}</p>
              <p className="text-body text-muted-foreground">{t('landing.mail.from')}</p>
            </div>
          </div>

          {videos.map((v, i) => (
            <div key={v.video_id} className="border-t border-border py-lg">
              <p className="flex items-center gap-xs text-body text-muted-foreground">
                <ChannelAvatar src={v.channel_thumbnail} name={v.channel_name} className="size-6" />
                <span>
                  <span className="text-title-sm">{v.channel_name}</span> · {formatVideoLength(v.duration_seconds ?? 0, locale)}
                </span>
              </p>
              <div className="mt-sm grid gap-sm sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-md">
                <img
                  src={`https://i.ytimg.com/vi/${v.video_id}/mqdefault.jpg`}
                  alt=""
                  loading="lazy"
                  className="aspect-video w-full rounded-lg object-cover"
                />
                <h3 className="text-title-md text-pretty text-foreground">{glue(v.title)}</h3>
              </div>
              <p className="mt-md text-body-lg text-pretty text-soft-foreground">{glue(v.takeaway ?? '')}</p>
              <div className="mt-md flex items-center">
                <button
                  type="button"
                  onClick={() => open(i)}
                  aria-pressed={i === active}
                  aria-controls="landing-summary-page"
                  className="inline-flex min-h-11 shrink-0 items-center rounded-lg bg-primary px-md text-title-sm text-primary-foreground transition-[filter] duration-normal hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {strings.fullSummary}
                </button>
                {/* From the pressed button to the page: card padding + gap. */}
                {i === active && (
                  <span
                    aria-hidden="true"
                    className="-mr-20 ml-xs hidden h-0.5 flex-1 bg-foreground lg:block"
                  />
                )}
              </div>
            </div>
          ))}
        </div>

        <span aria-hidden="true" className="ml-xxl block h-xl w-0.5 bg-foreground lg:hidden" />

        {/* ── The page it opens ── */}
        <div
          ref={pageRef}
          id="landing-summary-page"
          aria-live="polite"
          data-theme="light"
          className="scroll-mt-xl overflow-hidden rounded-xl bg-background text-foreground lg:mt-page-top lg:self-start"
        >
          <div aria-hidden="true" className="flex h-11 items-center gap-md border-b border-border bg-muted px-md">
            <span className="flex gap-1.5">
              <span className="size-2.5 rounded-full bg-border" />
              <span className="size-2.5 rounded-full bg-border" />
              <span className="size-2.5 rounded-full bg-border" />
            </span>
            <span className="flex h-7 min-w-0 flex-1 items-center rounded-md bg-background px-sm text-body-sm text-muted-foreground">
              feedmind.app/summary/{video.video_id}
            </span>
          </div>
          <div key={video.video_id} className="p-md motion-safe:animate-in motion-safe:fade-in motion-safe:duration-slow sm:p-xl">
            <SummaryHeader
              title={video.title}
              creator={video.channel_name}
              creatorAvatarUrl={video.channel_thumbnail}
              videoId={video.video_id}
              thumbnailUrl={video.thumbnail_url}
              readingMinutes={video.reading_minutes}
              durationSeconds={video.duration_seconds}
              // eslint-disable-next-line jsx-a11y/heading-has-content -- the content arrives in `props`
              renderTitle={(props) => <h3 {...props} />}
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
          </div>
        </div>
      </div>
    </section>
  );
}
