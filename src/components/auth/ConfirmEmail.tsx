'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Notice } from '@/components/frame/Notice';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';
import { useTranslation } from '@/lib/i18n';
import { LOCALE_HEADER } from '../../../emails/confirm-link';

/** Asks for the confirmation link. The words around it depend on what waits for it. */
export function ConfirmEmail({
  email,
  body,
  button,
  sent,
}: {
  email: string;
  body: string;
  button: string;
  sent: string;
}) {
  const { t, locale } = useTranslation();
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');

  const send = async () => {
    setState('sending');
    try {
      const { error } = await authClient.sendVerificationEmail({
        email,
        callbackURL: '/',
        fetchOptions: { headers: { [LOCALE_HEADER]: locale } },
      });
      setState(error ? 'failed' : 'sent');
    } catch (err) {
      console.error('[ConfirmEmail] Confirmation email request failed:', err);
      setState('failed');
    }
  };

  return (
    <section className="space-y-md">
      <div className="space-y-xs">
        <h2 className="text-title-xl text-foreground">{t('summary.confirmTitle')}</h2>
        <p className="max-w-[60ch] text-body-lg text-soft-foreground">{body}</p>
      </div>
      {state === 'sent' ? (
        <Notice tone="success">{sent}</Notice>
      ) : (
        <>
          {state === 'failed' && <Notice tone="error">{t('summary.confirmFailed')}</Notice>}
          <Button onClick={send} disabled={state === 'sending'}>
            {state === 'sending' && <Loader2 className="animate-spin" />}
            {button}
          </Button>
        </>
      )}
    </section>
  );
}
