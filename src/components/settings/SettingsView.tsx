'use client';

import { useId } from 'react';
import Link from 'next/link';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { ConfirmEmail } from '@/components/auth/ConfirmEmail';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { UserAvatar } from '@/components/frame/UserAvatar';
import { DIGEST_HOURS, TIER_NAME_KEYS, TIER_PRICE_KEYS, UI_LOCALE_OPTIONS, type DigestPrefs } from '@/hooks/useSettings';
import type { useAuth, UiLocale, UserTier } from '@/lib/auth/context';
import { useTranslation } from '@/lib/i18n';

/** One setting: what it is on the left, the control on the right. */
function Row({ title, description, children }: { title: React.ReactNode; description?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-lg gap-y-sm">
      <div className="min-w-0 flex-1 basis-56">
        <div className="text-title-md text-foreground">{title}</div>
        {description && <p className="mt-xxs max-w-[52ch] text-body-lg text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-md border-t border-border py-xl md:grid-cols-[200px_minmax(0,1fr)] md:gap-xl">
      {/* On the first line of the first row: half of its 64px, minus half a line. */}
      <h2 className="text-title-md text-muted-foreground md:pt-5.25">{title}</h2>
      <div className="space-y-md">{children}</div>
    </section>
  );
}

export interface SettingsViewProps {
  user: NonNullable<ReturnType<typeof useAuth>['user']>;
  tier: UserTier;
  uiLocale: UiLocale;
  signingOut: boolean;
  deleting: boolean;
  digestLoading: boolean;
  digestPrefs: DigestPrefs;
  onSignOut: () => void;
  onDeleteAccount: () => void;
  onChangeUiLocale: (locale: UiLocale) => void;
  onSaveDigest: (updates: Partial<DigestPrefs>) => void;
}

export function SettingsView({
  user, tier, uiLocale, signingOut, deleting, digestLoading, digestPrefs,
  onSignOut, onDeleteAccount, onChangeUiLocale, onSaveDigest,
}: SettingsViewProps) {
  const { t } = useTranslation();
  const digestId = useId();
  const priceKey = TIER_PRICE_KEYS[tier];

  return (
    <>
      <Section title={t('profile.account')}>
        <Row
          title={
            <span className="flex items-center gap-sm">
              <UserAvatar user={user} className="size-11" />
              <span className="min-w-0">
                {user.name && <span className="block truncate">{user.name}</span>}
                <span className="block truncate text-body-lg text-muted-foreground">{user.email}</span>
              </span>
            </span>
          }
        >
          <Button variant="outline" onClick={onSignOut} disabled={signingOut}>
            {t('auth.signOut')}
          </Button>
        </Row>
      </Section>

      <Section title={t('profile.subscription')}>
        <Row
          title={priceKey ? `${t(TIER_NAME_KEYS[tier])}, ${t(priceKey)}` : t(TIER_NAME_KEYS[tier])}
          description={t(`profile.${tier}Perks`)}
        >
          {tier === 'premium' ? null : (
            <Button asChild variant={tier === 'free' ? 'default' : 'outline'}>
              <Link href="/pricing">{t('profile.seePlans')}</Link>
            </Button>
          )}
        </Row>
        {tier !== 'free' && (
          <Row title={t('profile.manageSubscription')} description={t('profile.manageHint')}>
            <Button asChild variant="outline">
              {/* An API route that redirects to Stripe: a full navigation. */}
              <a href="/api/billing/portal">{t('profile.manage')}</a>
            </Button>
          </Row>
        )}
      </Section>

      <Section title={t('digest.title')}>
        <Row title={<label htmlFor={digestId}>{t('digest.receive')}</label>} description={t('digest.noNewVideos')}>
          {digestLoading ? (
            <Skeleton className="h-6 w-11 rounded-full" />
          ) : (
            <Switch
              id={digestId}
              checked={digestPrefs.enabled}
              onCheckedChange={(enabled) => onSaveDigest({ enabled })}
            />
          )}
        </Row>
        {digestPrefs.enabled && (
          <Row title={t('digest.sendHour')}>
            <Select
              value={String(digestPrefs.sendHour)}
              onValueChange={(value) => onSaveDigest({ sendHour: parseInt(value, 10) })}
            >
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
          </Row>
        )}
        {digestPrefs.enabled && !user.emailVerified && (
          <ConfirmEmail
            email={user.email}
            body={t('digest.needsEmail', { email: user.email })}
            button={t('summary.confirmButton')}
            sent={t('feed.confirmSent')}
          />
        )}
      </Section>

      <Section title={t('profile.uiLocale')}>
        <Row title={t('profile.uiLocaleHint')}>
          <Select value={uiLocale} onValueChange={(value) => onChangeUiLocale(value as UiLocale)}>
            <SelectTrigger aria-label={t('profile.uiLocale')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {UI_LOCALE_OPTIONS.map(({ value, labelKey, label }) => (
                <SelectItem key={value} value={value}>
                  {labelKey ? t(labelKey) : label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
      </Section>

      <Section title={t('profile.deleteAccount')}>
        <Row title={t('profile.deleteHint')} description={t('profile.deleteWarning')}>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" disabled={deleting} className="text-destructive">
                {deleting ? t('profile.deleting') : t('profile.deleteAccount')}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent size="sm">
              <AlertDialogHeader>
                <AlertDialogTitle>{t('profile.deleteDialogTitle')}</AlertDialogTitle>
                <AlertDialogDescription>{t('profile.deleteDialogDescription')}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t('profile.cancel')}</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={onDeleteAccount}>
                  {t('profile.deleteAction')}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </Row>
      </Section>
    </>
  );
}
