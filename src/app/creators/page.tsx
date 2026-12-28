'use client';

import CreatorManager from '@/components/creators/CreatorManager';
import { PageHeader } from '@/components/frame/PageHeader';
import { useSignedInOnly } from '@/hooks/useSignedInOnly';
import { useTranslation } from '@/lib/i18n';

export default function CreatorsPage() {
  const { t } = useTranslation();
  if (!useSignedInOnly()) return null;

  return (
    <>
      <PageHeader title={t('nav.creators')} description={t('creators.description')} />
      <CreatorManager />
    </>
  );
}
