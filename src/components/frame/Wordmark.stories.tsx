import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Wordmark } from './Wordmark';

const meta: Meta<typeof Wordmark> = { title: 'frame/Wordmark', component: Wordmark };
export default meta;

export const Default: StoryObj<typeof Wordmark> = {};
