'use client';

import { Loader2 } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface MagicLinkFormProps {
  email: string;
  onChange: (email: string) => void;
  submitting: boolean;
  onSubmit: (event: React.FormEvent) => void;
}

/** Asks for a sign-in link by email, for who has no password. */
export function MagicLinkForm({ email, onChange, submitting, onSubmit }: MagicLinkFormProps) {
  const { t } = useTranslation();

  return (
    <form onSubmit={onSubmit} className="space-y-lg">
      <div className="space-y-xs">
        <Label htmlFor="magic-email">{t('auth.emailLabel')}</Label>
        <Input
          id="magic-email"
          type="email"
          placeholder={t('auth.emailPlaceholder')}
          autoComplete="email"
          value={email}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={submitting || !email.trim()}>
        {submitting && <Loader2 className="animate-spin" />}
        {t('auth.magicLinkButton')}
      </Button>
    </form>
  );
}
