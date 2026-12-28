import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import ErrorPage from './error';

const meta: Meta<typeof ErrorPage> = {
  title: 'screens/Something went wrong',
  component: ErrorPage,
  parameters: { layout: 'fullscreen', who: 'guest' },
};
export default meta;

export const Failed: StoryObj<typeof ErrorPage> = { args: { error: new Error('story'), reset: () => {} } };
