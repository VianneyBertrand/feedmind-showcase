import { useEffect, useState } from 'react';
import type { Preview } from '@storybook/nextjs-vite';
import { ConvexProvider } from 'convex/react';
import { Toaster } from 'sonner';
import { schibsted, sora } from '../src/app/fonts';
import '../src/app/globals.css';
import { AuthContext, type AuthContextValue } from '../src/lib/auth/context';
import { I18nProvider } from '../src/lib/i18n';
import { fakeConvex, type ConvexAnswers } from './fake-convex';

const USERS: Record<'guest' | 'free' | 'unverified', AuthContextValue['user']> = {
  guest: null,
  free: { id: 'story', email: 'camille@example.com', name: 'Camille Martin', emailVerified: true },
  unverified: { id: 'story', email: 'camille@example.com', name: 'Camille Martin', emailVerified: false },
};

function authFor(who: keyof typeof USERS): AuthContextValue {
  const user = USERS[who];
  return {
    user,
    tier: 'free',
    summaryCount: 12,
    uiLocale: 'auto',
    loading: false,
    isGuest: !user,
    sessionUnreachable: false,
    refreshAuth: async () => {},
  };
}

/** The I18nProvider reads the stored language on mount: store it first. */
function Language({ locale, children }: { locale: 'fr' | 'en'; children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    localStorage.setItem('locale', locale);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true);
  }, [locale]);
  return ready ? <I18nProvider serverLocale={locale}>{children}</I18nProvider> : null;
}

const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'Light or dark',
      toolbar: { title: 'Theme', icon: 'mirror', items: ['dark', 'light'], dynamicTitle: true },
    },
    locale: {
      description: 'Language',
      toolbar: { title: 'Language', icon: 'globe', items: ['fr', 'en'], dynamicTitle: true },
    },
  },
  // Set by vitest.config.ts to run every story in each theme and language, on both screen sizes.
  initialGlobals: {
    theme: import.meta.env.STORYBOOK_THEME ?? 'dark',
    locale: import.meta.env.STORYBOOK_LOCALE ?? 'fr',
    viewport: { value: import.meta.env.STORYBOOK_SCREEN },
  },
  parameters: {
    layout: 'padded',
    viewport: {
      options: {
        phone: { name: 'Phone', styles: { width: '390px', height: '844px' } },
        computer: { name: 'Computer', styles: { width: '1280px', height: '800px' } },
      },
    },
    // An accessibility problem fails the story, not just a note in a panel.
    a11y: { test: 'error' },
    nextjs: { appDirectory: true },
    options: { storySort: { order: ['Start here', 'Spacing'] } },
  },
  decorators: [
    (Story, { globals, parameters }) => {
      const dark = globals.theme !== 'light';
      // On the root, as the site does: dialogs are drawn outside the story.
      document.documentElement.classList.toggle('dark', dark);
      document.body.classList.add(schibsted.variable, sora.variable, 'antialiased', 'bg-background', 'text-foreground');
      const locale = globals.locale === 'en' ? 'en' : 'fr';
      document.documentElement.lang = locale;

      return (
        <ConvexProvider client={fakeConvex((parameters.convex ?? {}) as ConvexAnswers)}>
          <AuthContext value={authFor((parameters.who ?? 'free') as keyof typeof USERS)}>
            <Language key={locale} locale={locale}>
              <Story />
              <Toaster />
            </Language>
          </AuthContext>
        </ConvexProvider>
      );
    },
  ],
};

export default preview;
