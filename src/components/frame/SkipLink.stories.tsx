import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, userEvent, within } from 'storybook/test';
import { SkipLink } from './SkipLink';

const meta: Meta<typeof SkipLink> = { title: 'frame/SkipLink', component: SkipLink };
export default meta;

/** As the keyboard finds it: unseen until then. */
export const Reached: StoryObj<typeof SkipLink> = {
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    await expect(within(canvasElement).getByRole('link')).toHaveFocus();
  },
};
