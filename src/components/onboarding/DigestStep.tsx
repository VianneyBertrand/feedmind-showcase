'use client';

import { Loader2 } from 'lucide-react';
import { Notice } from '@/components/frame/Notice';
import { StepHeader } from '@/components/onboarding/StepHeader';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { Onboarding } from '@/hooks/useOnboarding';
import { DIGEST_HOURS } from '@/hooks/useSettings';
import { useTranslation } from '@/lib/i18n';

type Props = Pick<
  Onboarding,
  | 'user' | 'digestHour' | 'setDigestHour' | 'digestEnabled' | 'setDigestEnabled'
  | 'submitting' | 'submitFailed' | 'handleSubmit' | 'setStep'
> & { takeFocus: boolean };

export function DigestStep({
  user, digestHour, setDigestHour, digestEnabled, setDigestEnabled,
  submitting, submitFailed, handleSubmit, setStep, takeFocus,
}: Props) {
  const { t } = useTranslation();

  return (
    <>
      <StepHeader step={2} title={t('digest.title')} description={t('onboarding.digestSubtitle')} takeFocus={takeFocus} />

      <div className="divide-y divide-border border-y border-border">
        <div className="flex min-h-section items-center justify-between gap-md">
          <label htmlFor="digest-enabled" className="text-title-md text-foreground">
            {t('digest.receive')}
          </label>
          <Switch id="digest-enabled" checked={digestEnabled} onCheckedChange={setDigestEnabled} />
        </div>
        {digestEnabled && (
          <div className="flex min-h-section items-center justify-between gap-md">
            <span className="text-title-md text-foreground">{t('digest.sendHour')}</span>
            <Select value={String(digestHour)} onValueChange={(v) => setDigestHour(parseInt(v, 10))}>
              <SelectTrigger aria-label={t('digest.sendHour')} className="tabular-nums">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DIGEST_HOURS.map((h) => (
                  <SelectItem key={h} value={String(h)} className="tabular-nums">
                    {h.toString().padStart(2, '0')}:00
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {digestEnabled && user?.emailVerified === false && (
        <p className="mt-md text-body-lg text-muted-foreground">{t('digest.needsEmail', { email: user.email })}</p>
      )}

      {submitFailed && (
        <div className="mt-lg">
          <Notice tone="error">{t('onboarding.error')}</Notice>
        </div>
      )}

      <div className="mt-xl space-y-xs">
        <Button size="lg" className="w-full" onClick={handleSubmit} disabled={submitting}>
          {submitting && <Loader2 className="animate-spin" />}
          {submitting ? t('onboarding.submitting') : t('onboarding.submit')}
        </Button>
        <Button variant="ghost" className="w-full" onClick={() => setStep('creators')} disabled={submitting}>
          {t('onboarding.back')}
        </Button>
      </div>
    </>
  );
}
