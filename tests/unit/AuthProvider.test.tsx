// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';

const refetch = vi.fn(async () => {});
let state: Record<string, unknown>;

vi.mock('@/lib/auth-client', () => ({ authClient: { useSession: () => ({ ...state, refetch }) } }));
vi.mock('convex/react', () => ({ useQuery: () => undefined, useMutation: () => vi.fn() }));

import { AuthProvider, useAuth } from '@/lib/auth/context';

const USER = { id: 'u1', email: 'a@feedmind.test', emailVerified: true };
const PENDING = { data: null, error: null, isPending: true };
const FAILED = { data: null, error: { status: 500 }, isPending: false };

function Seen() {
  const { isGuest, loading, user, sessionUnreachable } = useAuth();
  return <p>{`${isGuest ? 'guest' : 'member'} ${loading ? 'loading' : 'settled'} ${user?.id ?? '-'}${sessionUnreachable ? ' unreachable' : ''}`}</p>;
}
const tree = (maybeSignedIn: boolean) => (
  <AuthProvider maybeSignedIn={maybeSignedIn}>
    <Seen />
  </AuthProvider>
);

describe('AuthProvider: a session check that fails', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    refetch.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('keeps a signed-in user signed in, and asks again', () => {
    state = FAILED;
    const { rerender } = render(tree(true));
    expect(screen.getByText('member loading -')).toBeDefined();
    act(() => void vi.advanceTimersByTime(1000));
    expect(refetch).toHaveBeenCalledTimes(1);

    state = { data: { user: USER }, error: null, isPending: false };
    rerender(tree(true));
    expect(screen.getByText('member settled u1')).toBeDefined();
  });

  it('waits longer after each failure, then says so', () => {
    state = FAILED;
    const { rerender } = render(tree(true));
    const failAgainAfter = (ms: number) => {
      act(() => void vi.advanceTimersByTime(ms));
      state = PENDING;
      rerender(tree(true));
      state = { ...FAILED, error: { status: 500 } };
      rerender(tree(true));
    };
    failAgainAfter(1000);
    act(() => void vi.advanceTimersByTime(1999));
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.getByText('member loading -')).toBeDefined();
    failAgainAfter(1);
    expect(refetch).toHaveBeenCalledTimes(2);
    expect(screen.getByText('member loading - unreachable')).toBeDefined();

    state = { data: { user: USER }, error: null, isPending: false };
    rerender(tree(true));
    expect(screen.getByText('member settled u1')).toBeDefined();
  });

  it('stays signed out after a sign-out without a reload', () => {
    state = { data: { user: USER }, error: null, isPending: false };
    const { rerender } = render(tree(true));
    state = { data: null, error: null, isPending: false };
    rerender(tree(true));
    state = FAILED;
    rerender(tree(true));
    expect(screen.getByText('guest settled -')).toBeDefined();
  });

  it('still shows the public page to a visitor', () => {
    state = FAILED;
    render(tree(false));
    expect(screen.getByText('guest settled -')).toBeDefined();
  });

  it.each([
    ['an empty session', { data: null, error: null, isPending: false }],
    ['a 401', { data: null, error: { status: 401 }, isPending: false }],
  ])('takes %s for signed out, and does not ask again', (_, answer) => {
    state = answer;
    render(tree(true));
    expect(screen.getByText('guest settled -')).toBeDefined();
    act(() => void vi.advanceTimersByTime(60_000));
    expect(refetch).not.toHaveBeenCalled();
  });

  it('keeps the known user when a later check fails', () => {
    state = { data: { user: USER }, error: { status: 500 }, isPending: false };
    render(tree(true));
    expect(screen.getByText('member settled u1')).toBeDefined();
  });
});
