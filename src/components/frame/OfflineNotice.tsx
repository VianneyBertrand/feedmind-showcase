'use client';

import { Notice } from '@/components/frame/Notice';
import { useTranslation } from '@/lib/i18n';

/** Nothing fails offline, it waits: say so, or what is loading looks broken. */
export function OfflineNotice({ online }: { online: boolean }) {
  const { t } = useTranslation();
  if (online) return null;

  return (
    <div className="mb-lg">
      <Notice tone="error">{t('errors.offline')}</Notice>
    </div>
  );
}
