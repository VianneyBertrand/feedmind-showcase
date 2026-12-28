import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import SummaryDialog from './SummaryDialog';
import { getLandingShot } from '@/components/landing/landing-fixtures';
import { VIDEO } from '@/stories/fixtures';
import { API_ERROR_CODES } from '@/types/api';

const summary = getLandingShot('fr').summaries[VIDEO.video_id];

const meta: Meta<typeof SummaryDialog> = {
  title: 'screens/Summary',
  component: SummaryDialog,
  args: {
    open: true,
    video: VIDEO,
    summary,
    isLoading: false,
    isStreaming: false,
    streamedContent: '',
    error: null,
    onClose: () => {},
    onRetry: () => {},
    onAction: async () => true,
  },
};
export default meta;
type Story = StoryObj<typeof SummaryDialog>;

const failed = (code?: string) => ({ summary: null, error: { code, message: '' } });

export const Ready: Story = {};
export const Favorite: Story = { args: { video: { ...VIDEO, is_favorite: true } } };
export const Visitor: Story = { parameters: { who: 'guest' } };
export const Loading: Story = { args: { summary: null, isLoading: true } };
export const BeingWritten: Story = {
  args: { summary: null, isStreaming: true, streamedContent: summary.content.slice(0, 200) },
};
export const Failed: Story = { args: failed() };
export const ConnectionCut: Story = { args: failed('STREAM_CUT') };
export const NoSubtitles: Story = { args: failed(API_ERROR_CODES.TRANSCRIPT_NOT_FOUND) };
export const FreeLimit: Story = { args: failed(API_ERROR_CODES.QUOTA_EXCEEDED) };
