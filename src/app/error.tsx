'use client';

import * as Sentry from '@sentry/nextjs';
import { Fragment, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { frameFor } from '@/components/frame/AppFrame';
import { SitePage } from '@/components/frame/SitePage';
import { MAIN_ID } from '@/components/frame/SkipLink';
import { useAuth } from '@/lib/auth/context';
import { useTranslation } from '@/lib/i18n';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useTranslation();
  const { isGuest } = useAuth();
  // A bare page draws its own <main>, and this screen has just replaced it.
  const bare = frameFor(usePathname() ?? '/', isGuest) === 'bare';
  const Frame = bare ? 'main' : Fragment;

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <Frame {...(bare ? { id: MAIN_ID } : {})}>
      <SitePage title={t('errorPage.title')} description={t('errorPage.description')}>
        <Button size="lg" onClick={reset}>
          {t('errorPage.retry')}
        </Button>
      </SitePage>
    </Frame>
  );
}
