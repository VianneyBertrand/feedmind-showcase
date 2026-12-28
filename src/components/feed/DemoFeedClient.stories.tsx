import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import DemoFeedClient from './DemoFeedClient';

const meta: Meta<typeof DemoFeedClient> = {
  title: 'screens/Demo',
  component: DemoFeedClient,
  parameters: { who: 'guest' },
};
export default meta;

export const Everyone: StoryObj<typeof DemoFeedClient> = {};
