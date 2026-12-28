// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const createProfile = vi.fn(() => Promise.resolve());
const push = vi.fn();
let preloaded: unknown;
let user: { id: string } | null;
let isAuthenticated: boolean;

vi.mock('convex/react', () => ({
  // Skipped, or still in flight: either way the live query has no answer yet.
  useQuery: () => undefined,
  useMutation: () => createProfile,
  useConvexAuth: () => ({ isAuthenticated, isLoading: !isAuthenticated }),
  usePreloadedQuery: () => preloaded,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('@/lib/auth/context', () => ({
  useAuth: () => ({ user, isGuest: !user, loading: false }),
}));
vi.mock('@/components/feed/FeedSkeleton', () => ({ FeedPageSkeleton: () => null }));

import FeedRouter from '@/components/feed/FeedRouter';

describe('FeedRouter, signed in with a preloaded profile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    user = { id: 'u1' };
    isAuthenticated = true;
  });

  // The server answers `null` for a brand-new account. Read as "still loading",
  // it left every new account on the feed skeleton for good.
  it('creates the profile of a brand-new account', () => {
    preloaded = null;
    render(<FeedRouter preloadedProfile={{} as never} />);
    expect(createProfile).toHaveBeenCalledOnce();
  });

  // The page knows the session a moment before the database does, and asking in
  // between was refused: the account stayed without a profile.
  it('waits for the database to know the session', () => {
    preloaded = null;
    isAuthenticated = false;
    const page = () => <FeedRouter preloadedProfile={{} as never} />;
    const { rerender } = render(page());
    expect(createProfile).not.toHaveBeenCalled();

    isAuthenticated = true;
    rerender(page());
    expect(createProfile).toHaveBeenCalledOnce();
  });

  it('sends an account that has not finished onboarding to it', () => {
    preloaded = { onboardingCompleted: false };
    render(<FeedRouter preloadedProfile={{} as never} />);
    expect(createProfile).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith('/onboarding');
  });

  // Deleting an account removes the profile a moment before it signs out. The
  // page still open must not make a new one (and send a welcome email).
  it('leaves a deleted account deleted, then serves the next one', () => {
    const page = () => <FeedRouter preloadedProfile={{} as never} />;
    preloaded = { onboardingCompleted: true };
    const { rerender } = render(page());
    preloaded = null;
    rerender(page());
    expect(createProfile).not.toHaveBeenCalled();

    user = null;
    rerender(page());
    user = { id: 'u2' };
    rerender(page());
    expect(createProfile).toHaveBeenCalledOnce();
  });
});
