'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { useTranslation } from '@/lib/i18n';
import { CONFIRM_SIGNED_OUT, LOCALE_HEADER } from '../../../emails/confirm-link';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/frame/Notice';
import { GoogleIcon } from './GoogleIcon';
import { MagicLinkForm } from './MagicLinkForm';
import { emailPasswordSchema, PasswordForm, type EmailPasswordValues } from './PasswordForm';

interface AuthFormProps {
  mode: 'sign-in' | 'sign-up';
  /** `?error=` of a login link that did not work. */
  linkError?: string;
}

export function AuthForm({ mode, linkError }: AuthFormProps) {
  const router = useRouter();
  const { t, locale } = useTranslation();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [magicLinkSent, setMagicLinkSent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [byLink, setByLink] = useState(false);

  const passwordForm = useForm<EmailPasswordValues>({
    resolver: zodResolver(emailPasswordSchema),
    defaultValues: { email: '', password: '' },
  });

  const [magicEmail, setMagicEmail] = useState('');
  const [magicSubmitting, setMagicSubmitting] = useState(false);

  const linkErrorText =
    linkError === CONFIRM_SIGNED_OUT
      ? t('auth.confirmSignedOut')
      : t(linkError === 'expired' ? 'auth.errorExpired' : 'auth.errorGeneric');
  // What the server answers is in English: only its status and code are read.
  const serverMessage = (error: { status: number; code?: string }) => {
    if (error.status === 429) return t('auth.tooMany');
    if (error.code?.startsWith('USER_ALREADY_EXISTS')) return t('auth.emailTaken');
    return t('auth.errorGeneric');
  };

  // The old link's error is over once something else is tried.
  const [tried, setTried] = useState(false);
  const displayError = serverError ?? (linkError && !tried ? linkErrorText : null);

  const handleGoogleSignIn = async () => {
    setServerError(null);
    setGoogleLoading(true);
    try {
      const { error } = await authClient.signIn.social({
        provider: 'google',
        callbackURL: '/',
      });
      // Better Auth answers with the error instead of throwing it.
      if (error) {
        setServerError(serverMessage(error));
        setGoogleLoading(false);
      }
      // Google OAuth redirects the browser — loading stays true until redirect
    } catch (err) {
      console.error('[AuthForm] Google sign-in failed:', err);
      setServerError(t('auth.errorGeneric'));
      setGoogleLoading(false);
    }
  };

  const onSignIn = async (values: EmailPasswordValues) => {
    setServerError(null);
    try {
      const result = await authClient.signIn.email({
        email: values.email.trim(),
        password: values.password,
      });
      if (result.error) {
        // Only a 401 speaks of the password. Anything else is on our side.
        setServerError(result.error.status === 401 ? t('auth.invalidCredentials') : serverMessage(result.error));
      } else {
        router.push('/');
      }
    } catch (err) {
      console.error('[AuthForm] Email sign-in failed:', err);
      setServerError(t('auth.errorGeneric'));
    }
  };

  const onSignUp = async (values: EmailPasswordValues) => {
    setServerError(null);
    try {
      const result = await authClient.signUp.email({
        email: values.email.trim(),
        password: values.password,
        name: values.email.trim().split('@')[0],
        // The language of the email that checks the address.
        fetchOptions: { headers: { [LOCALE_HEADER]: locale } },
      });
      if (result.error) {
        setServerError(serverMessage(result.error));
      } else {
        router.push('/');
      }
    } catch (err) {
      console.error('[AuthForm] Email sign-up failed:', err);
      setServerError(t('auth.errorGeneric'));
    }
  };

  const onMagicLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = magicEmail.trim();
    if (!trimmed || !trimmed.includes('@')) return;
    setServerError(null);
    setTried(true);
    setMagicLinkSent(false);
    setMagicSubmitting(true);
    try {
      const result = await authClient.signIn.magicLink({
        email: trimmed,
        callbackURL: '/',
        // Read by sendMagicLink (convex/auth.ts) to write the email in the
        // language the visitor is using.
        metadata: { locale },
      });
      if (result.error) {
        setServerError(serverMessage(result.error));
      } else {
        setMagicLinkSent(true);
      }
    } catch (err) {
      console.error('[AuthForm] Magic link request failed:', err);
      setServerError(t('auth.errorGeneric'));
    } finally {
      setMagicSubmitting(false);
    }
  };

  const toggleByLink = () => {
    setServerError(null);
    setMagicLinkSent(false);
    setByLink(!byLink);
  };

  const signingUp = mode === 'sign-up';

  return (
    <div>
      <h1 className="text-display-lg text-foreground">{t(signingUp ? 'auth.signUpTitle' : 'auth.signInTitle')}</h1>
      <p className="mt-xs text-body-lg text-muted-foreground">
        {t(signingUp ? 'auth.hasAccount' : 'auth.noAccount')}{' '}
        <Link
          href={signingUp ? '/login' : '/signup'}
          className="rounded-sm text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t(signingUp ? 'auth.hasAccountLink' : 'auth.noAccountLink')}
        </Link>
      </p>

      <div className="mt-xl space-y-lg">
        {displayError && <Notice tone="error">{displayError}</Notice>}
        {magicLinkSent && <Notice tone="success">{t('auth.magicLinkSent')}</Notice>}

        <Button variant="outline" size="lg" className="w-full" onClick={handleGoogleSignIn} disabled={googleLoading}>
          {googleLoading ? <Loader2 className="animate-spin" /> : <GoogleIcon />}
          {t('auth.googleButton')}
        </Button>

        <div className="flex items-center gap-md text-body text-muted-foreground" aria-hidden="true">
          <span className="h-px flex-1 bg-border" />
          {t('auth.or')}
          <span className="h-px flex-1 bg-border" />
        </div>

        {byLink ? (
          <MagicLinkForm email={magicEmail} onChange={setMagicEmail} submitting={magicSubmitting} onSubmit={onMagicLinkSubmit} />
        ) : (
          <PasswordForm form={passwordForm} signingUp={signingUp} onSubmit={signingUp ? onSignUp : onSignIn} />
        )}

        <Button variant="ghost" className="w-full" onClick={toggleByLink}>
          {t(byLink ? 'auth.usePassword' : 'auth.useMagicLink')}
        </Button>
      </div>

      <p className="mt-lg text-body text-muted-foreground">{t('auth.tosNote')}</p>
    </div>
  );
}
