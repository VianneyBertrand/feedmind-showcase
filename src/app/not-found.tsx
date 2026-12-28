'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { SitePage } from '@/components/frame/SitePage';
import { useTranslation } from '@/lib/i18n';

export default function NotFound() {
  const { t } = useTranslation();

  return (
    <SitePage title={t('errorPage.notFound')} description={t('errorPage.notFoundHint')}>
      <Button asChild size="lg">
        <Link href="/">{t('errorPage.backHome')}</Link>
      </Button>
    </SitePage>
  );
}
