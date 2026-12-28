'use client';

import { useCallback, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Creator avatar, falling back to the initial when the image fails to load.
 *
 * Decoration: the creator's name is always written next to it, so a screen
 * reader that also read the picture would say it twice.
 *
 * YouTube channel thumbnail URLs rot. The feed dialog handled that; the public
 * summary page carried its own copy of the markup without the `onError`, so the
 * same dead URL showed an initial in one surface and a broken-image icon in the
 * other. One component now — the two surfaces cannot drift again.
 *
 * `onError` alone is not enough here. The feed mounts this after a click, so the
 * browser starts the request from React and the handler is always attached in
 * time. The public page is server-rendered: the `<img>` reaches the browser in
 * the HTML, and a URL that fails does so before hydration ever attaches a
 * listener — the event is gone by the time React is listening, and the fallback
 * that "handles" it never runs. The ref callback catches exactly that case, by
 * asking a settled image whether it actually decoded.
 *
 * The fallback carries no `dark:` variant on purpose. Both surfaces that mount
 * it force the light palette — the dialog via `force-light`, the public page via
 * `data-theme="light"` — but Tailwind's `dark:` keys off the `.dark` class on
 * `html`, which those overrides do not remove. A `dark:bg-foreground` therefore
 * painted a black disc onto a white document whenever the reader had the app in
 * dark mode. `bg-muted` resolves through the tokens and is correct in both.
 */
export function ChannelAvatar({
  src,
  name,
  className,
}: {
  src: string | null;
  name: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const initial = name?.charAt(0)?.toUpperCase() || '?';

  // `complete` is true once the browser has finished trying, success or not;
  // a zero natural width is how a settled image says it decoded nothing.
  const catchPreHydrationError = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, []);

  if (!src || failed) {
    return (
      <span
        aria-hidden="true"
        className={cn('inline-flex size-8 rounded-full shrink-0 bg-muted items-center justify-center', className)}
      >
        <span className="text-caption text-muted-foreground">{initial}</span>
      </span>
    );
  }

  return (
    <img
      ref={catchPreHydrationError}
      src={src}
      alt=""
      className={cn('size-8 rounded-full shrink-0 object-cover', className)}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}
