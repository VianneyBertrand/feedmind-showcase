import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SummarySkeleton } from './SummarySkeleton';

const meta: Meta<typeof SummarySkeleton> = { title: 'summary/SummarySkeleton', component: SummarySkeleton };
export default meta;

export const Loading: StoryObj<typeof SummarySkeleton> = {};
