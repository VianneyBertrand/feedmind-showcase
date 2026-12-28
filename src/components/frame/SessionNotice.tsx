'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth/context';
import { useTranslation } from '@/lib/i18n';

const TOAST_ID = 'session';

/** Says why the page stays empty while the account cannot be reached. Goes away by itself. */
export function SessionNotice() {
  const { sessionUnreachable } = useAuth();
  const { t } = useTranslation();

  useEffect(() => {
    if (!sessionUnreachable) return;
    // At the top: it stays, and at the bottom it would cover the phone's tab bar.
    toast.error(t('errors.session'), { id: TOAST_ID, duration: Infinity, position: 'top-center' });
    return () => void toast.dismiss(TOAST_ID);
  }, [sessionUnreachable, t]);

  return null;
}
