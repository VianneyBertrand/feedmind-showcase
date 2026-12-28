import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PublicSummaryView } from './PublicSummaryView';
import { getLandingShot } from '@/components/landing/landing-fixtures';

const meta: Meta<typeof PublicSummaryView> = {
  title: 'screens/Shared summary',
  component: PublicSummaryView,
  parameters: { layout: 'fullscreen' },
  // The route is always light (AppFrame), whatever the reader's theme.
  globals: { theme: 'light' },
};
export default meta;
type Story = StoryObj<typeof PublicSummaryView>;

/** The page takes its language as a prop, not from the reader's settings: follow the toolbar by hand. */
function story(available: boolean): Story {
  return {
    render: (_args, { globals }) => {
      const locale = globals.locale === 'en' ? 'en' : 'fr';
      const shot = getLandingShot(locale);
      const video = shot.videos[0];
      return (
        <PublicSummaryView
          title={video.title}
          creator={video.channel_name}
          videoId={video.video_id}
          durationSeconds={video.duration_seconds}
          summaryContent={available ? shot.summaries[video.video_id].content : null}
          locale={locale}
        />
      );
    },
  };
}

export const Ready = story(true);
export const Unavailable = story(false);
