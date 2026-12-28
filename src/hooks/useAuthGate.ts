'use client';

import { useCallback } from 'react';
import { useAuth } from '@/lib/auth/context';
import { useTranslation } from '@/lib/i18n';

export type GuestBlockedAction =
  | 'favorite'
  | 'followLimit'
  | 'export';

const i18nKeyMap: Record<GuestBlockedAction, string> = {
  favorite: 'guest.blocked.favorite',
  followLimit: 'guest.blocked.followLimit',
  export: 'guest.blocked.export',
};

function showToast(message: string) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { toast } = require('sonner') as { toast: { info: (msg: string) => void } };
    toast.info(message);
  } catch {
    // Expected only if sonner cannot be loaded: fall back to a DOM event so
    // the block is still announced rather than silently swallowed.
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('auth-gate-blocked', { detail: { message } }),
      );
    }
  }
}

/**
 * Hook that gates actions behind authentication.
 * Guest users are blocked from all actions.
 */
export function useAuthGate() {
  const { isGuest } = useAuth();

  const { t } = useTranslation();

  const isRestricted = isGuest;

  const gate = useCallback(
    (action: GuestBlockedAction): boolean => {
      if (!isGuest) return true;

      const message = t(i18nKeyMap[action] as Parameters<typeof t>[0]);
      showToast(message);
      return false;
    },
    [isGuest, t],
  );

  return { gate, isRestricted };
}
