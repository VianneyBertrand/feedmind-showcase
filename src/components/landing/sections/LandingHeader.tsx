'use client';

import Link from 'next/link';
import { LANDING_CONTAINER } from '@/components/landing/container';
import { useTranslation } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';

export default function LandingHeader() {
  const { t, locale, setLocale } = useTranslation();

  return (
    <header className="sticky top-0 z-50 bg-background">
      <div className={cn(LANDING_CONTAINER, 'flex h-16 items-center justify-between')}>
        <Link href="/" className="flex h-11 shrink-0 items-center">
          <span className="font-sora text-title-xl lowercase text-foreground">feedmind</span>
        </Link>
        <div className="flex items-center gap-md md:gap-lg">
          {/* At the top and not in the footer, on phones too: whoever needs this
              button cannot read the page they would have to cross to find it.
              `lang` has each label pronounced in its own language. */}
          <div className="flex items-center">
            {(['fr', 'en'] as const).map((code) => (
              <button
                key={code}
                type="button"
                lang={code}
                onClick={() => setLocale(code)}
                aria-pressed={locale === code}
                aria-label={code === 'fr' ? t('language.fr') : t('language.en')}
                className={cn(
                  'inline-flex min-h-11 min-w-8 items-center justify-center text-body transition-colors duration-normal hover:text-foreground',
                  locale === code ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
          <Link
            href="/pricing"
            className="hidden min-h-11 items-center text-body text-muted-foreground transition-colors duration-normal hover:text-foreground sm:inline-flex"
          >
            {t('landing.header.plans')}
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center text-title-sm text-foreground transition-colors duration-normal hover:text-time"
          >
            {t('landing.header.signIn')}
          </Link>
        </div>
      </div>
    </header>
  );
}
