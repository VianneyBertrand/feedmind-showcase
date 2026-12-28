import { describe, it, expect } from 'vitest';
import { batchFailureCounts } from '../../convex/lib/summarizeFailure';

type ErrorType = 'invalid_request_error' | 'billing_error' | 'rate_limit_error' | 'overloaded_error' | 'api_error';

function errored(type: ErrorType, message = 'message') {
  return {
    type: 'errored' as const,
    error: { type: 'error' as const, request_id: null, error: { type, message } },
  };
}

describe('batchFailureCounts', () => {
  it('counts a request the model refuses for what it contains', () => {
    expect(batchFailureCounts(errored('invalid_request_error', 'prompt is too long'))).toBe(true);
  });

  it('does not count an empty balance, even reported as an invalid request', () => {
    // Message stored in production on 210 videos.
    const message = 'Your credit balance is too low to access the Anthropic API.';
    expect(batchFailureCounts(errored('invalid_request_error', message))).toBe(false);
    expect(batchFailureCounts(errored('billing_error'))).toBe(false);
  });

  it.each(['rate_limit_error', 'overloaded_error', 'api_error'] as const)(
    'does not count %s',
    (type) => {
      expect(batchFailureCounts(errored(type))).toBe(false);
    }
  );

  it('does not count a request that never ran', () => {
    expect(batchFailureCounts({ type: 'expired' })).toBe(false);
    expect(batchFailureCounts({ type: 'canceled' })).toBe(false);
  });
});
