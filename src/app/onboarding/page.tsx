'use client';

import { OnboardingView } from '@/components/onboarding/OnboardingView';
import { useOnboarding } from '@/hooks/useOnboarding';
import { useOnline } from '@/hooks/useOnline';

export default function OnboardingPage() {
  return <OnboardingView {...useOnboarding()} online={useOnline()} />;
}
