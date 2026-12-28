// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AuthForm } from '@/components/auth/AuthForm';

const signUp = vi.hoisted(() => vi.fn());
vi.mock('@/lib/auth-client', () => ({ authClient: { signUp: { email: signUp } } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/i18n', () => ({ useTranslation: () => ({ t: (key: string) => `said ${key}`, locale: 'fr' }) }));

async function submit(email: string, password: string) {
  const user = userEvent.setup();
  render(<AuthForm mode="sign-up" />);
  await user.type(screen.getByLabelText('said auth.emailLabel'), email);
  await user.type(screen.getByLabelText('said auth.passwordLabel'), password);
  await user.click(screen.getByRole('button', { name: 'said auth.signUpButton' }));
}

describe('AuthForm, in the reader\u2019s language', () => {
  it('says what is wrong with a short password', async () => {
    await submit('a@b.co', 'short');
    expect(await screen.findByText('said auth.passwordShort')).toBeDefined();
    expect(signUp).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: 422, code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL', message: 'User already exists' }, 'auth.emailTaken'],
    [{ status: 429, message: 'Too many requests' }, 'auth.tooMany'],
    [{ status: 500, message: 'Internal words' }, 'auth.errorGeneric'],
  ])('never shows the server\u2019s words (%o)', async (error, expected) => {
    signUp.mockResolvedValueOnce({ error });
    await submit('a@b.co', 'long enough');
    expect((await screen.findByRole('alert')).textContent).toBe(`said ${expected}`);
  });
});
