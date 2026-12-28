'use client';

import { ConfirmEmail } from '@/components/auth/ConfirmEmail';
import { Notice } from '@/components/frame/Notice';
import { Button } from '@/components/ui/button';
import { STREAM_CUT, type SummarizeError } from '@/hooks/useSummarize';
import { useAuth } from '@/lib/auth/context';
import { useTranslation } from '@/lib/i18n';
import { API_ERROR_CODES } from '@/types/api';
import { FREE_MAX_SUMMARIES, FREE_SHORTS_PER_DAY } from '../../../convex/lib/tierLimits';

/**
 * No button: the same answer would come back, or, after a cut stream, a second
 * summary would be paid for while the first is still being written.
 */
const FINAL: string[] = [
  API_ERROR_CODES.QUOTA_EXCEEDED,
  API_ERROR_CODES.SHORTS_LIMIT,
  API_ERROR_CODES.TRANSCRIPT_NOT_FOUND,
  // The limit is counted over an hour.
  API_ERROR_CODES.RATE_LIMIT_EXCEEDED,
  STREAM_CUT,
];

/**
 * Why there is no summary, and what to do about it. The words are chosen here
 * from the code: the server's own message is in English only.
 */
export function SummaryProblem({ error, onRetry }: { error: SummarizeError; onRetry?: () => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();

  if (error.code === API_ERROR_CODES.EMAIL_NOT_VERIFIED && user) {
    return (
      <ConfirmEmail
        email={user.email}
        body={t('summary.confirmBody', { email: user.email })}
        button={t('summary.confirmButton')}
        sent={t('summary.confirmSent')}
      />
    );
  }

  const message =
    error.code === API_ERROR_CODES.QUOTA_EXCEEDED
      ? user
        ? t('summary.freeLimit', { count: FREE_MAX_SUMMARIES })
        : t('summary.guestLimit')
      : error.code === API_ERROR_CODES.SHORTS_LIMIT
        ? t('summary.shortsLimit', { count: FREE_SHORTS_PER_DAY })
        : error.code === API_ERROR_CODES.TRANSCRIPT_NOT_FOUND
          ? t('summary.noTranscript')
          : error.code === API_ERROR_CODES.RATE_LIMIT_EXCEEDED
            ? t('summary.tooMany')
            : error.code === STREAM_CUT
              ? t('summary.cut')
              : t('errors.summary');

  return (
    <div className="space-y-md">
      <Notice tone="error">{message}</Notice>
      {onRetry && !FINAL.includes(error.code ?? '') && (
        <Button variant="outline" onClick={onRetry}>
          {t('summary.retry')}
        </Button>
      )}
    </div>
  );
}
