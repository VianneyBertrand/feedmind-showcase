'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/frame/PageHeader';
import { SettingsView } from '@/components/settings/SettingsView';
import { Skeleton } from '@/components/ui/skeleton';
import { useSettings } from '@/hooks/useSettings';
import { useSignedInOnly } from '@/hooks/useSignedInOnly';
import { useTranslation } from '@/lib/i18n';

/** `/api/billing/portal` comes back here when Stripe could not be opened. */
function useBillingError() {
  const { t } = useTranslation();
  useEffect(() => {
    // Read from the address bar: `useSearchParams` would need a Suspense boundary.
    const url = new URL(window.location.href);
    if (url.searchParams.get('billing') !== 'failed') return;
    // A tick later: on a full load the page runs before the toaster listens.
    const timer = setTimeout(() => {
      toast.error(t('errors.billing'), { id: 'billing' });
      // Said once: not again on a reload or a change of language.
      url.searchParams.delete('billing');
      // `null`, so that Next's router learns the new address too.
      window.history.replaceState(null, '', url);
    });
    return () => clearTimeout(timer);
  }, [t]);
}

/**
 * The settings, all of them, on one page at every size.
 *
 * They were a chain of small panels in a menu on computers and another chain on
 * phones. Seven controls do not need a chain: each is here, with its value.
 */
export default function SettingsPage() {
  const { t } = useTranslation();
  const ready = useSignedInOnly();
  const { signOut, deleteAccount, changeUiLocale, saveDigest, user, ...settings } = useSettings();
  useBillingError();

  return (
    <>
      <PageHeader title={t('nav.settings')} />
      {!ready || !user ? (
        <div className="space-y-md" aria-hidden="true">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : (
        <SettingsView
          {...settings}
          user={user}
          onSignOut={signOut}
          onDeleteAccount={deleteAccount}
          onChangeUiLocale={changeUiLocale}
          onSaveDigest={saveDigest}
        />
      )}
    </>
  );
}
