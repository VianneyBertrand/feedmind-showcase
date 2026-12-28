'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useInView } from 'framer-motion';
import { Pause, Play } from 'lucide-react';

import { LANDING_CONTAINER } from '@/components/landing/container';
import { useTranslation } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';

/**
 * The feed, filmed.
 *
 * `scripts/record-landing.mjs` drives the shipping components with real content
 * (`/landing/record/feed`), once at desktop size and once on a phone: a desktop
 * clip shrunk to 360 px shows a product nobody can read. Run
 * `pnpm record:landing` after any change to the feed or the summary window.
 */
function Clip({ stem, label, className }: { stem: string; label: string; className?: string }) {
  const { t } = useTranslation();
  const frameRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const inView = useInView(frameRef, { amount: 0.4 });
  /** Start fetching just before the frame is reached, never at page load. */
  const near = useInView(frameRef, { margin: '200px' });

  const [playing, setPlaying] = useState(false);
  /** Set when the visitor pauses, so scrolling back does not restart the clip. */
  const [userPaused, setUserPaused] = useState(false);

  /**
   * React mounts the sources after the video element, by which time the
   * browser has settled on "no source": without `load()` it never fetches, and
   * says nothing.
   */
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !near) return;
    v.preload = 'auto';
    v.load();
  }, [near, stem]);

  /**
   * Plays only while on screen. Starts whatever `prefers-reduced-motion` says:
   * the clip is the content of the section, and the pause button is always
   * there (WCAG 2.2.2).
   */
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (!inView) v.pause();
    // play() rejects when a pause() interrupts it or when the browser refuses
    // autoplay; the visitor still has the button.
    else if (!userPaused) v.play().catch(() => {});
  }, [inView, userPaused, stem]);

  const toggle = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    setUserPaused(!v.paused);
    // Same expected rejections as above; the button shows the state.
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  }, []);

  return (
    <div
      ref={frameRef}
      // The poster is a background too: play() drops the attribute from display
      // even when no data arrives, and a stalled clip showed a black box.
      className={cn('relative overflow-hidden rounded-xl bg-cover ring-1 ring-border', className)}
      style={{ backgroundImage: `url(${stem}.webp)` }}
    >
      <video
        key={stem}
        ref={videoRef}
        poster={`${stem}.webp`}
        muted
        loop
        playsInline
        preload="none"
        tabIndex={-1}
        aria-label={label}
        className="size-full object-cover"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      >
        {/* VP9 first: lighter. Older Safari falls back to the MP4. */}
        <source src={`${stem}.webm`} type="video/webm" />
        <source src={`${stem}.mp4`} type="video/mp4" />
      </video>
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? t('landing.feed.pause') : t('landing.feed.play')}
        className="absolute right-sm bottom-sm flex size-11 items-center justify-center rounded-full bg-background/80 text-foreground transition-colors duration-normal hover:bg-background focus-visible:outline-2 focus-visible:outline-ring"
      >
        {playing ? <Pause className="size-4" strokeWidth={1.75} /> : <Play className="size-4" strokeWidth={1.75} />}
      </button>
    </div>
  );
}

export default function FeedShow() {
  const { t, locale } = useTranslation();
  const lang = locale === 'fr' ? 'fr' : 'en';

  return (
    <section className={cn(LANDING_CONTAINER, 'pt-page-top lg:pt-40')}>
      <h2 className="text-section text-balance text-foreground">{t('landing.feed.title')}</h2>
      <p className="mt-md max-w-[42em] text-body-xl text-pretty text-muted-foreground">{t('landing.feed.body')}</p>
      <Clip
        stem={`/landing/feed-${lang}`}
        label={t('landing.feed.clip')}
        className="mt-xl hidden aspect-[1280/760] md:block lg:mt-xxl"
      />
      <Clip
        stem={`/landing/feed-phone-${lang}`}
        label={t('landing.feed.clip')}
        className="mx-auto mt-xl aspect-[390/720] max-w-97.5 md:hidden"
      />
    </section>
  );
}
