// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SummaryProblem } from '@/components/feed/SummaryProblem';

vi.mock('@/lib/auth/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/auth/ConfirmEmail', () => ({ ConfirmEmail: () => null }));

const show = (code: string | undefined, onRetry = vi.fn()) => {
  render(<SummaryProblem error={{ code, message: 'Server words.' }} onRetry={onRetry} />);
  return onRetry;
};

describe('SummaryProblem', () => {
  it.each([
    [undefined, 'errors.summary'],
    ['SERVICE_UNAVAILABLE', 'errors.summary'],
  ])('offers to try again after %s', (code, message) => {
    const retry = show(code);
    expect(screen.getByRole('alert').textContent).toBe(message);
    fireEvent.click(screen.getByRole('button', { name: 'summary.retry' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it.each([
    ['TRANSCRIPT_NOT_FOUND', 'summary.noTranscript'],
    ['QUOTA_EXCEEDED', 'summary.guestLimit'],
    ['RATE_LIMIT_EXCEEDED', 'summary.tooMany'],
    ['STREAM_CUT', 'summary.cut'],
  ])('has no button for %s', (code, message) => {
    show(code);
    expect(screen.getByRole('alert').textContent).toBe(message);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
