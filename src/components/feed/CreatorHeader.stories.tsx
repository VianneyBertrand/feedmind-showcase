import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CreatorHeader } from './CreatorHeader';
import { CREATORS } from '@/stories/fixtures';

const meta: Meta<typeof CreatorHeader> = { title: 'feed/CreatorHeader', component: CreatorHeader };
export default meta;

export const Default: StoryObj<typeof CreatorHeader> = { args: { creator: CREATORS[0] } };
