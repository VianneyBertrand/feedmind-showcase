'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Wordmark } from '@/components/frame/Wordmark';
import { useAuth } from '@/lib/auth/context';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** Header of the pages outside the app: a document, the plans, a dead link. */
export function SiteHeader({ width }: { width: string }) {
  const { t } = useTranslation();
  const { isGuest } = useAuth();

  return (
    <header data-site-header className="border-b border-border bg-background text-foreground">
      <div className={cn('flex h-16 items-center justify-between', width)}>
        <Wordmark />
        {isGuest && (
          <Button asChild variant="outline">
            <Link href="/login">{t('guest.signIn')}</Link>
          </Button>
        )}
      </div>
    </header>
  );
}
