'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { feedHref, type FeedView } from '@/hooks/useFeedView';

/**
 * A link to one view of the feed. On the feed itself the switch happens in the
 * browser: the page is the same, so there is nothing to ask the server for.
 */
export function FeedLink({
  view,
  base = '/',
  ...props
}: { view: FeedView; base?: string } & Omit<React.ComponentProps<typeof Link>, 'href'>) {
  const pathname = usePathname();
  const href = feedHref(view, base);

  return (
    <Link
      href={href}
      onClick={(e) => {
        // Let the browser handle "open in a new tab".
        if (pathname !== base || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        window.history.pushState(null, '', href);
        window.scrollTo(0, 0);
      }}
      {...props}
    />
  );
}
