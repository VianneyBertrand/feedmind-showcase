'use client';

import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { type UseFormReturn } from 'react-hook-form';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import type { TranslationKey } from '@/lib/i18n/translations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  useFormField,
} from '@/components/ui/form';

/** The messages are keys: the form says them in the reader's language. */
export const emailPasswordSchema = z.object({
  email: z.string().email('auth.invalidEmail'),
  // 128 is Better Auth's own limit.
  password: z.string().min(8, 'auth.passwordShort').max(128, 'auth.passwordLong'),
});

export type EmailPasswordValues = z.infer<typeof emailPasswordSchema>;

/** Under its field, the schema's key said in words. */
function Invalid() {
  const { t } = useTranslation();
  const { error } = useFormField();
  return error?.message ? <FormMessage>{t(error.message as TranslationKey)}</FormMessage> : null;
}

const never = () => () => {};

/** False in the server's HTML, true once React answers the form. */
const useListening = () => useSyncExternalStore(never, () => true, () => false);

interface PasswordFormProps {
  form: UseFormReturn<EmailPasswordValues>;
  signingUp: boolean;
  onSubmit: (values: EmailPasswordValues) => Promise<void>;
}

export function PasswordForm({ form, signingUp, onSubmit }: PasswordFormProps) {
  const { t } = useTranslation();
  const formRef = useRef<HTMLFormElement>(null);
  const listening = useListening();

  // The page shows the fields before it can listen to them. What was typed, or
  // filled by the browser, in between is taken over: the next render would erase it.
  useLayoutEffect(() => {
    for (const name of ['email', 'password'] as const) {
      const input = formRef.current?.querySelector<HTMLInputElement>(`input[name="${name}"]`);
      if (input?.value) form.setValue(name, input.value);
    }
  }, [form]);

  return (
    <Form {...form}>
      <form ref={formRef} onSubmit={form.handleSubmit(onSubmit)} className="space-y-lg">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('auth.emailLabel')}</FormLabel>
              <FormControl>
                <Input type="email" placeholder={t('auth.emailPlaceholder')} autoComplete="email" {...field} />
              </FormControl>
              <Invalid />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('auth.passwordLabel')}</FormLabel>
              <FormControl>
                <Input
                  type="password"
                  placeholder={t(signingUp ? 'auth.passwordNewPlaceholder' : 'auth.passwordPlaceholder')}
                  autoComplete={signingUp ? 'new-password' : 'current-password'}
                  {...field}
                />
              </FormControl>
              <Invalid />
            </FormItem>
          )}
        />
        <Button type="submit" size="lg" className="w-full" disabled={!listening || form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
          {t(signingUp ? 'auth.signUpButton' : 'auth.signInButton')}
        </Button>
      </form>
    </Form>
  );
}
