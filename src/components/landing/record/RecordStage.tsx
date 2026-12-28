'use client';

import { useTranslation } from '@/lib/i18n/context';
import { AppLayout } from '@/components/frame/AppFrame';
import AuthFeedClient from '@/components/feed/AuthFeedClient';
import FixtureBackend from './FixtureBackend';
import { MailPane } from './RecordPanes';

/**
 * The stage the panes are filmed on: `fixed inset-0`, over whatever frame the
 * route itself gets. The recording viewport is sized to the pane, so the frame
 * Playwright captures is exactly the pane and nothing else.
 *
 * `dark` is forced for the same reason the landing forces it (`LandingPage.tsx`):
 * a clip is a frozen theme, and it must be the one the landing shows.
 *
 * The feed pane mounts the real signed-in screen in its real frame, never a
 * lookalike: a hand-drawn replica used to stand here, and it had quietly
 * drifted. `FixtureBackend` swaps what the real components read from; see that
 * file for why the seam is at the Convex client.
 */
export default function RecordStage({ pane }: { pane: 'feed' | 'mail' }) {
  const { locale } = useTranslation();
  const lang = locale === 'fr' ? 'fr' : 'en';

  if (pane === 'mail') {
    return (
      <div data-rec="stage" className="dark fixed inset-0 z-[9999] overflow-hidden bg-canvas">
        <MailPane />
      </div>
    );
  }

  return (
    <div
      data-rec="stage"
      className="dark fixed inset-0 z-[9999] overflow-y-auto bg-canvas"
    >
      <FixtureBackend locale={lang}>
        <AppLayout pathname="/">
          <AuthFeedClient />
        </AppLayout>
      </FixtureBackend>
    </div>
  );
}
