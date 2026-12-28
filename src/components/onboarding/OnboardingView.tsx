'use client';

import { FocusPage } from '@/components/frame/FocusPage';
import { OfflineNotice } from '@/components/frame/OfflineNotice';
import { CreatorsStep } from '@/components/onboarding/CreatorsStep';
import { DigestStep } from '@/components/onboarding/DigestStep';
import { Skeleton } from '@/components/ui/skeleton';
import type { Onboarding } from '@/hooks/useOnboarding';
import { useTranslation } from '@/lib/i18n';

/** The onboarding screen, drawn from what it is given: `useOnboarding` does the rest. */
export function OnboardingView({ online, ...onboarding }: Onboarding & { online: boolean }) {
  const { t } = useTranslation();
  const offline = <OfflineNotice online={online} />;

  if (onboarding.pending) {
    return (
      <FocusPage>
        {offline}
        {/* The shape of the first step, while the session loads. */}
        <div role="status" className="space-y-xl">
          <span className="sr-only">{t('onboarding.loading')}</span>
          <div className="space-y-sm">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </FocusPage>
    );
  }

  return (
    <FocusPage>
      {offline}
      {onboarding.step === 'creators' ? (
        <CreatorsStep {...onboarding} takeFocus={onboarding.stepChanged} />
      ) : (
        <DigestStep {...onboarding} takeFocus={onboarding.stepChanged} />
      )}
    </FocusPage>
  );
}
