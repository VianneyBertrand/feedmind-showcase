import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { EmptyState } from './EmptyState';
import { Button } from '@/components/ui/button';

const meta: Meta<typeof EmptyState> = {
  title: 'frame/EmptyState',
  component: EmptyState,
  args: { description: 'Aucune chaîne ne correspond à cette recherche.' },
};
export default meta;
type Story = StoryObj<typeof EmptyState>;

export const Message: Story = {};
export const WithTitleAndAction: Story = {
  args: { title: 'Rien ici', action: <Button variant="outline">Effacer</Button> },
};
