import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SuggestedCreators } from './SuggestedCreators';
import { getDemoCreators } from '@/lib/config/popular-creators';
import { useTranslation } from '@/lib/i18n';

const latest = (['fr', 'en'] as const).flatMap((locale) =>
  getDemoCreators(locale)
    .slice(0, 2)
    .map((c) => ({ channelId: c.channel_id, title: 'La dernière vidéo de la chaîne', readingMinutes: 3, durationSeconds: 1260 })),
);

const meta: Meta = {
  title: 'account/SuggestedCreators',
  parameters: { convex: { 'creators:list': [], 'creators:suggestedVideos': latest } },
};
export default meta;

function Suggestions() {
  const { t } = useTranslation();
  return <SuggestedCreators title={t('creators.suggestions')} />;
}

export const WithLatestVideo: StoryObj = { render: () => <Suggestions /> };
export const VideosLoading: StoryObj = {
  render: () => <Suggestions />,
  parameters: { convex: { 'creators:list': [] } },
};
