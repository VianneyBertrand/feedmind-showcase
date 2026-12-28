'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { DemoSidebar, Sidebar } from '@/components/frame/Sidebar';
import { OfflineNotice } from '@/components/frame/OfflineNotice';
import { SiteHeader } from '@/components/frame/SiteHeader';
import { MAIN_ID, SkipLink } from '@/components/frame/SkipLink';
import { SITE_TEXT, SITE_WIDE } from '@/components/frame/site';
import { TabBar } from '@/components/frame/TabBar';
import { Wordmark } from '@/components/frame/Wordmark';
import { useAuth } from '@/lib/auth/context';
import { useFeedView } from '@/hooks/useFeedView';
import { useOnline } from '@/hooks/useOnline';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/**
 * The one frame every screen sits in.
 *
 * - `app`: the product. Sidebar from 1024px, tab bar below. One column, one
 *   width, one set of margins: a page inside brings its content, not a layout.
 * - `site`: a page read from outside, with the header and nothing else.
 * - `bare`: the page draws everything (landing, sign-in, onboarding).
 */
type Frame = 'app' | 'site' | 'bare';

const APP_PAGES = ['/', '/creators', '/profile', '/pricing'];
const BARE_PAGES = ['/login', '/signup', '/onboarding'];

export function frameFor(pathname: string, isGuest: boolean): Frame {
  if (pathname === '/demo') return 'app';
  if (BARE_PAGES.includes(pathname) || pathname.startsWith('/landing/')) return 'bare';
  if (APP_PAGES.includes(pathname) && !isGuest) return 'app';
  return pathname === '/' ? 'bare' : 'site';
}

export function AppFrame({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SkipLink />
      <Framed>{children}</Framed>
    </>
  );
}

function Framed({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '/';
  const { isGuest } = useAuth();
  const frame = frameFor(pathname, isGuest);

  if (frame === 'bare') return children;

  if (frame === 'site') {
    // The summary opened from the daily email is a document: light for everyone,
    // header and dead link included.
    const isPublicSummary = pathname.startsWith('/summary/');
    return (
      <div
        className="flex min-h-dvh flex-col bg-background text-foreground"
        {...(isPublicSummary ? { 'data-theme': 'light' } : {})}
      >
        <SiteHeader width={pathname === '/pricing' ? SITE_WIDE : SITE_TEXT} />
        <main id={MAIN_ID} className="flex flex-1 flex-col">{children}</main>
      </div>
    );
  }

  return <AppLayout pathname={pathname}>{children}</AppLayout>;
}

/** Exported for the film set of the landing (`landing/record`), which has its own address. */
export function AppLayout({ pathname, children }: { pathname: string; children: React.ReactNode }) {
  const { t } = useTranslation();
  const feedView = useFeedView();
  const online = useOnline();
  const demo = pathname === '/demo';

  return (
    <div className="bg-background text-foreground lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      {demo ? (
        <DemoSidebar view={feedView} />
      ) : (
        <Sidebar view={pathname === '/' ? feedView : null} onSettings={pathname === '/profile'} />
      )}

      <div className="min-w-0">
        <header className="flex h-14 items-center justify-between px-md md:px-xl lg:hidden">
          <Wordmark />
          {demo && (
            <Button asChild>
              <Link href="/signup">{t('demo.cta')}</Link>
            </Button>
          )}
        </header>
        <main
          id={MAIN_ID}
          className={cn(
            'mx-auto w-full max-w-244 px-md pt-md md:px-xl lg:min-h-dvh lg:pt-xxl lg:pb-section',
            // Clear of the tab bar.
            demo ? 'pb-xxl' : 'pb-[calc(88px+env(safe-area-inset-bottom))]',
          )}
        >
          <OfflineNotice online={online} />
          {children}
        </main>
      </div>

      {!demo && (
        <TabBar
          view={pathname === '/' ? feedView : null}
          page={pathname === '/creators' ? 'creators' : pathname === '/profile' ? 'settings' : null}
        />
      )}
    </div>
  );
}
