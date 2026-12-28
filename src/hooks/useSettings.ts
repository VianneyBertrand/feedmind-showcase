'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { authClient } from '@/lib/auth-client';
import { useAuth, type UserTier, type UiLocale } from '@/lib/auth/context';
import { useTranslation } from '@/lib/i18n';
import { toast } from 'sonner';
import { translations, type TranslationKey } from '@/lib/i18n/translations';

/** What the settings page does; the page itself only lays it out. */

export const TIER_NAME_KEYS: Record<UserTier, TranslationKey> = {
  free: 'upgrade.free.name',
  pro: 'upgrade.pro.name',
  premium: 'upgrade.premium.name',
};

/** Prices come from the dictionary — never a literal. */
export const TIER_PRICE_KEYS: Record<UserTier, TranslationKey | null> = {
  free: null,
  pro: 'profile.proPrice',
  premium: 'profile.premiumPrice',
};

export const UI_LOCALE_OPTIONS: {
  value: UiLocale;
  labelKey?: TranslationKey;
  label?: string;
}[] = [
  { value: 'auto', labelKey: 'profile.uiLocaleAuto' },
  { value: 'fr', label: 'Français' },
  { value: 'en', label: 'English' },
];

/** Digest send hours offered to the user, 6:00 through 22:00. */
export const DIGEST_HOURS = Array.from({ length: 17 }, (_, i) => i + 6);

/** "Ada Lovelace" gives AL; one word or an email, its first two letters. */
export function getInitials(nameOrEmail: string): string {
  const words = nameOrEmail.split('@')[0].trim().split(/\s+/);
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
}

export interface DigestPrefs {
  enabled: boolean;
  sendHour: number;
  timezone: string;
}

export function useSettings() {
  const router = useRouter();
  const { t, setLocale } = useTranslation();
  const { user, uiLocale, tier } = useAuth();

  const updateSettingsMutation = useMutation(api.users.updateSettings);
  const digestPrefsQuery = useQuery(api.digest.getPreferences);
  const setDigestMutation = useMutation(api.digest.setPreferences);

  const [signingOut, setSigningOut] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Nothing is shown before the answer: "off" would be a lie, and a tap on it
  // would save the default hour over the chosen one.
  // Until Convex knows who is asking, the query answers null, as for no setting.
  const { isAuthenticated } = useConvexAuth();
  const digestLoading = !isAuthenticated || digestPrefsQuery === undefined;
  const digestPrefs: DigestPrefs = {
    enabled: digestPrefsQuery?.enabled ?? false,
    sendHour: digestPrefsQuery?.sendHour ?? 8,
    timezone:
      digestPrefsQuery?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
  };

  const signOut = useCallback(async () => {
    setSigningOut(true);
    try {
      // Better Auth answers with the error instead of throwing it.
      const { error } = await authClient.signOut();
      if (error) throw new Error(`Sign out returned ${error.status}`);
      router.push('/');
    } catch (err) {
      console.error('[useSettings] Sign out failed:', err);
      toast.error(t('errors.signOut'));
    } finally {
      setSigningOut(false);
    }
  }, [router, t]);

  const deleteAccount = useCallback(async () => {
    setDeleting(true);
    try {
      // The server route, not the Convex mutation: it cancels the Stripe
      // subscription before anything is deleted.
      const res = await fetch('/api/account', {
        method: 'DELETE',
        // The server refuses if the cookie is another account's by now.
        headers: { 'x-account-id': user?.id ?? '' },
      });
      // Not signed in: the session expired, or an earlier try did delete the
      // account and its answer was lost. The login page settles which.
      const signedOut = res.status === 401;
      // Trying again from this page would be refused again: say what to do.
      if (res.status === 409) {
        toast.error(t('errors.otherAccount'));
        setDeleting(false);
        return;
      }
      if (!res.ok && !signedOut) throw new Error(`DELETE /api/account returned ${res.status}`);
      // The sessions are already erased, this only clears the cookies: a
      // failure here must not read as "your account was not deleted".
      await authClient.signOut().catch((err) => {
        console.error('[useSettings] Clearing the cookies failed:', err);
      });
      // A full load, not router.push: the session stays in memory a moment
      // longer, and the feed would take its owner for a new user to welcome.
      window.location.assign(signedOut ? '/login' : '/');
    } catch (err) {
      // The button comes back so the user can retry, and a toast says why:
      // it used to come back with no explanation at all.
      console.error('[useSettings] Account deletion failed:', err);
      toast.error(t('errors.deleteAccount'));
      setDeleting(false);
    }
  }, [t, user?.id]);

  const changeUiLocale = useCallback(
    (newLocale: UiLocale) => {
      const shown =
        newLocale === 'fr' || newLocale === 'en'
          ? newLocale
          : navigator.languages?.find((l) => l.startsWith('fr'))
            ? 'fr'
            : 'en';
      setLocale(shown);
      // The interface switches locally right away; only the saved preference
      // is lost if this fails, and it shows again on the next load.
      updateSettingsMutation({ uiLocale: newLocale }).catch((err) => {
        console.error('[useSettings] Saving the interface language failed:', err);
        // In the language just picked: `t` here still speaks the previous one.
        toast.error(translations[shown].errors.save);
      });
    },
    [setLocale, updateSettingsMutation]
  );

  const saveDigest = useCallback(
    async (updates: Partial<DigestPrefs>) => {
      const next = { ...digestPrefs, ...updates };
      try {
        await setDigestMutation({
          enabled: next.enabled,
          sendHour: next.sendHour,
          timezone: next.timezone,
        });
      } catch (err) {
        // The controls read the reactive query, so a failed save leaves them
        // on the stored value instead of showing a change that did not happen.
        console.error('[useSettings] Saving digest preferences failed:', err);
        toast.error(t('errors.save'));
      }
    },
    // digestPrefs is derived from the reactive query, so it is a new object each
    // render; depending on its fields keeps the callback stable.
    [digestPrefs.enabled, digestPrefs.sendHour, digestPrefs.timezone, setDigestMutation, t] // eslint-disable-line react-hooks/exhaustive-deps
  );

  return {
    user,
    tier,
    uiLocale,
    signingOut,
    deleting,
    digestLoading,
    digestPrefs,
    signOut,
    deleteAccount,
    changeUiLocale,
    saveDigest,
  };
}
