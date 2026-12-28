import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { FeedPageSkeleton } from './FeedSkeleton';

const meta: Meta<typeof FeedPageSkeleton> = { title: 'feed/Skeleton', component: FeedPageSkeleton };
export default meta;

export const Loading: StoryObj<typeof FeedPageSkeleton> = {};
