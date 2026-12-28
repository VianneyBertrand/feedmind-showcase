import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SummaryMarkdown } from './SummaryMarkdown';

const CONTENT = `Le créateur montre **comment** tenir un projet sur la durée.

## Ce qu'il faut retenir

- Commencer petit.
- Publier tôt.

### Et ensuite

Une phrase de conclusion.`;

const meta: Meta<typeof SummaryMarkdown> = {
  title: 'summary/SummaryMarkdown',
  component: SummaryMarkdown,
  args: { content: CONTENT },
};
export default meta;
type Story = StoryObj<typeof SummaryMarkdown>;

export const Complete: Story = {};
export const Streaming: Story = { args: { content: CONTENT.slice(0, 120), streaming: true } };
