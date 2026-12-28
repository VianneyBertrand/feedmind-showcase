'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/frame/Notice';
import { SITE_WIDE } from '@/components/frame/site';
import { PageHeader } from '@/components/frame/PageHeader';
import { TIER_NAME_KEYS } from '@/hooks/useSettings';
import { useAuth, type UserTier } from '@/lib/auth/context';
import { PLAN_FEATURES } from '@/lib/config/plans';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const TIERS: UserTier[] = ['free', 'pro', 'premium'];

export default function PricingPage() {
  return (
    <Suspense>
      <PricingContent />
    </Suspense>
  );
}

function PricingContent() {
  const { t } = useTranslation();
  const { isGuest, tier: currentTier } = useAuth();
  const params = useSearchParams();
  const limitReached = params.get('reason') === 'creators';
  // `/api/checkout` comes back here when Stripe could not be opened.
  const checkoutFailed = params.get('checkout') === 'failed';

  return (
    // Signed in, the page sits in the app's column, which has its own margins.
    <div className={cn(isGuest && [SITE_WIDE, 'py-xxl md:py-section'])}>
      <PageHeader
        title={t('upgrade.title')}
        description={t(limitReached ? 'sheet.creatorLimitReached' : 'guest.banner.pricingSubtitle')}
      />

      {checkoutFailed && (
        <div className="mb-lg">
          <Notice tone="error">{t('errors.checkout')}</Notice>
        </div>
      )}

      {/* One table, three columns: the lines of a plan face the same lines of
          the next one, which is what a comparison is for. */}
      <div className="grid divide-y divide-border rounded-xl border border-border md:grid-cols-3 md:divide-x md:divide-y-0">
        {TIERS.map((tier) => (
          <section key={tier} className="flex flex-col p-lg">
            <div className="flex items-baseline justify-between gap-sm">
              <h2 className="text-title-xl text-foreground">{t(TIER_NAME_KEYS[tier])}</h2>
              {tier === 'pro' && currentTier !== 'pro' && (
                <span className="text-body text-muted-foreground">{t('guest.banner.popular')}</span>
              )}
            </div>
            <p className="mt-xs flex items-baseline gap-xxs">
              <span className="text-display-lg text-foreground">
                {t(tier === 'free' ? 'upgrade.free.price' : `upgrade.${tier}.priceMonthly`)}
              </span>
              <span className="text-body-lg text-muted-foreground">{t(`upgrade.${tier}.period`)}</span>
            </p>

            <ul className="my-lg space-y-sm">
              {PLAN_FEATURES.map((key) => (
                <li key={key} className="flex items-start gap-sm text-body-lg text-foreground">
                  <Check className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  {t(`upgrade.features.${key}.${tier}`)}
                </li>
              ))}
            </ul>

            <div className="mt-auto">
              <PlanAction tier={tier} />
            </div>
          </section>
        ))}
      </div>

      <p className="mt-lg text-body-lg text-muted-foreground">{t('upgrade.reassurance')}</p>
    </div>
  );
}

function PlanAction({ tier }: { tier: UserTier }) {
  const { t } = useTranslation();
  const { user, isGuest, tier: currentTier } = useAuth();

  // Signed in, but the account is not read yet: its plan is unknown, not free.
  // The empty space keeps the columns in place.
  if (!isGuest && !user) return <div className="h-11 md:h-10" aria-hidden="true" />;

  if (!isGuest && tier === currentTier) {
    return (
      <Button variant="outline" disabled className="w-full">
        {t('upgrade.currentPlan')}
      </Button>
    );
  }
  // Going down is a cancellation or a change: it lives in the settings, with Stripe.
  if (!isGuest && TIERS.indexOf(tier) < TIERS.indexOf(currentTier)) return null;
  if (tier === 'free') {
    return (
      <Button asChild variant="outline" className="w-full">
        <Link href="/signup">{t('guest.banner.ctaFree')}</Link>
      </Button>
    );
  }
  return (
    <Button asChild variant={tier === 'pro' ? 'default' : 'outline'} className="w-full">
      {/* An API route that redirects to Stripe: a full navigation. */}
      <a href={`/api/checkout?plan=${tier}`}>{t(tier === 'pro' ? 'upgrade.ctaPro' : 'upgrade.ctaPremium')}</a>
    </Button>
  );
}
