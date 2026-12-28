// @vitest-environment jsdom
import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Back from Stripe, the feed said nothing: a payment looked like it had done nothing. */

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('sonner', () => ({ toast }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('@/lib/auth/context', () => ({ useAuth: () => ({ user: { emailVerified: true } }) }));
vi.mock('@/lib/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
// The feed itself is not the subject: its view is the search, drawn empty.
vi.mock('@/hooks/useFeedView', () => ({ useFeedView: () => ({ kind: 'search' }) }));
vi.mock('@/hooks/useFeed', () => ({ useFeed: () => ({ performAction: vi.fn() }) }));
vi.mock('@/hooks/useSemanticSearch', () => ({ useSemanticSearch: () => ({ results: [] }) }));
vi.mock('@/components/feed/SearchResults', () => ({ SearchResults: () => null }));

import AuthFeedClient from '@/components/feed/AuthFeedClient';

describe('back from a payment', () => {
  beforeEach(() => vi.clearAllMocks());

  it('says the plan is confirmed, once', async () => {
    window.history.pushState({}, '', '/?checkout=success');
    render(<AuthFeedClient />);
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(toast.success).toHaveBeenCalledWith('auth.planConfirmed', expect.anything());
    expect(window.location.search).toBe('');
  });

  it('says nothing for a payment that was given up', async () => {
    window.history.pushState({}, '', '/?checkout=cancelled');
    render(<AuthFeedClient />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(toast.success).not.toHaveBeenCalled();
  });
});
