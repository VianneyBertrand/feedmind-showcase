import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SitePage } from './SitePage';
import { Button } from '@/components/ui/button';

const meta: Meta<typeof SitePage> = { title: 'frame/SitePage', component: SitePage, parameters: { layout: 'fullscreen' } };
export default meta;
type Story = StoryObj<typeof SitePage>;

export const DeadLink: Story = {
  args: {
    title: 'Cette page n’existe pas',
    description: 'Le lien est peut-être ancien.',
    children: <Button>Retour à l’accueil</Button>,
  },
};
