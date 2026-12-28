import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Skeleton } from './skeleton';

const meta: Meta = { title: 'ui/Skeleton' };
export default meta;

export const Lines: StoryObj = {
  render: () => (
    <div className="max-w-[360px] space-y-xs">
      <Skeleton className="h-6 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
    </div>
  ),
};
