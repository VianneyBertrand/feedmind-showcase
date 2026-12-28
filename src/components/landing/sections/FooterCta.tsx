'use client';

import Link from 'next/link';
import { LANDING_CONTAINER } from '@/components/landing/container';
import { useTranslation } from '@/lib/i18n/context';

const LINK = 'inline-flex min-h-11 items-center transition-colors duration-normal hover:text-foreground';

export default function FooterCta() {
  const { t } = useTranslation();

  return (
    <div className={LANDING_CONTAINER}>
      <section aria-labelledby="closing-title" className="py-page-top lg:py-40">
        <h2 id="closing-title" className="text-section text-balance text-foreground">
          <span className="block">{t('landing.footer.headline')}</span>
          <span className="block">{t('landing.footer.headlineSub')}</span>
        </h2>
        <Link
          href="/signup"
          className="mt-xl inline-flex h-12 items-center rounded-lg bg-primary px-lg text-title-md text-primary-foreground transition-[filter] duration-normal hover:brightness-110"
        >
          {t('landing.footer.cta')}
        </Link>
      </section>

      <footer className="flex flex-wrap items-center gap-x-lg border-t border-border py-md text-body text-muted-foreground">
        <span className="w-full py-xs font-sora text-title-xl lowercase text-foreground md:w-auto md:flex-1">feedmind</span>
        <Link href="/legal" className={LINK}>{t('landing.footer.legal')}</Link>
        <Link href="/privacy" className={LINK}>{t('landing.footer.privacy')}</Link>
        {/* The server counts the year in UTC, the browser in its own timezone:
            around New Year the two differ for a few hours. */}
        <span className="inline-flex min-h-11 items-center" suppressHydrationWarning>
          &copy; {new Date().getFullYear()} FeedMind
        </span>
      </footer>
    </div>
  );
}
