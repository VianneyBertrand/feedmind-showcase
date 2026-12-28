// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The settings page, with the real dictionary: "does an English user read
 * English" is one of the questions, and a stub that echoes keys cannot answer.
 *
 * Deleting an account used to fire on the first click on a computer, and the
 * hour of the daily email could not be changed there. One page now, so one test.
 */

const saveDigest = vi.fn(() => Promise.resolve());
const fetchMock = vi.fn(() => Promise.resolve(new Response('{}')));
const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));

const signOut = vi.fn(() => Promise.resolve<{ error: { status: number } | null }>({ error: null }));

vi.mock('sonner', () => ({ toast: { error: toastError } }));

const prefs = vi.hoisted(() => ({ value: undefined as unknown }));
const stored = { enabled: true, sendHour: 8, timezone: 'Europe/Paris' };

vi.mock('convex/react', () => ({
  useConvexAuth: () => ({ isAuthenticated: true }),
  useQuery: () => prefs.value,
  useMutation: () => saveDigest,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/auth-client', () => ({ authClient: { signOut: () => signOut() } }));
vi.mock('@/lib/auth/context', () => ({
  useAuth: () => ({
    user: { id: 'u1', email: 'someone@feedmind.test', name: 'Someone' },
    uiLocale: 'en',
    tier: 'free',
    isGuest: false,
    loading: false,
  }),
}));
vi.mock('@/lib/i18n', async () => {
  const { translations } = await vi.importActual<typeof import('@/lib/i18n/translations')>(
    '@/lib/i18n/translations'
  );
  const read = (key: string) =>
    key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], translations.en);
  return { useTranslation: () => ({ locale: 'en', setLocale: vi.fn(), t: (key: string) => read(key) as string }) };
});

import SettingsPage from '@/app/profile/page';

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

describe('settings page', () => {
  // jsdom has no layout: Radix Select calls these on the option it focuses.
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);

  beforeEach(() => {
    vi.clearAllMocks();
    prefs.value = stored;
    vi.stubGlobal('fetch', fetchMock);
  });

  function open() {
    const { container } = render(<SettingsPage />);
    return { container, user: userEvent.setup({ pointerEventsCheck: 0 }) };
  }

  it('speaks English to an English user', () => {
    const { container } = open();
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/Supprimer|irréversible|Abonnement|Mail quotidien/);
  });

  it('asks before it deletes the account', async () => {
    const { user } = open();
    await user.click(screen.getByRole('button', { name: 'Delete account' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('deletes the account once confirmed', async () => {
    const { user } = open();
    await user.click(screen.getByRole('button', { name: 'Delete account' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/account', { method: 'DELETE', headers: { 'x-account-id': 'u1' } });
  });

  it('says to reload when another account is signed in', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 409 }));
    const { user } = open();
    await user.click(screen.getByRole('button', { name: 'Delete account' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('Another account is signed in now. Reload the page, then try again.')
    );
  });

  it('says so when the account could not be deleted, and lets them try again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 500 }));
    const { user } = open();
    await user.click(screen.getByRole('button', { name: 'Delete account' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Your account could not be deleted. Please try again.'));
    expect(signOut).not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: 'Delete account' })).toBeEnabled();
  });

  it('saves the hour picked for the daily email', async () => {
    const { user } = open();
    await user.click(screen.getByRole('combobox', { name: 'Send time' }));
    await user.click(screen.getByRole('option', { name: '14:00' }));
    expect(saveDigest).toHaveBeenCalledWith(expect.objectContaining({ enabled: true, sendHour: 14 }));
  });

  it('offers no switch before the saved setting is known', () => {
    prefs.value = undefined;
    open();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('says once that the subscription page could not be opened', async () => {
    window.history.pushState({}, '', '/profile?billing=failed');
    open();
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('The subscription page could not be opened. Please try again.', {
        id: 'billing',
      })
    );
    expect(window.location.search).toBe('');
  });

  it('turns the daily email off', async () => {
    const { user } = open();
    await user.click(screen.getByRole('switch', { name: 'Receive the daily email' }));
    expect(saveDigest).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
  });

  it('says so when the daily email setting is not saved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    saveDigest.mockRejectedValueOnce(new Error('network'));
    const { user } = open();
    await user.click(screen.getByRole('switch', { name: 'Receive the daily email' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('That didn\u2019t save. Please try again.'));
  });

  it('says so in the language just picked when the language is not saved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    saveDigest.mockRejectedValueOnce(new Error('network'));
    const { user } = open();
    await user.click(screen.getByRole('combobox', { name: /language/i }));
    await user.click(screen.getByRole('option', { name: 'Français' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('L’enregistrement n’a pas marché. Réessaie.'));
  });

  it('says so when signing out fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    signOut.mockResolvedValueOnce({ error: { status: 500 } });
    const { user } = open();
    await user.click(screen.getByRole('button', { name: /sign out|log out/i }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('You are still signed in. Please try again.'));
  });
});
