import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Notice } from './Notice';

const meta: Meta<typeof Notice> = { title: 'frame/Notice', component: Notice };
export default meta;
type Story = StoryObj<typeof Notice>;

export const Error: Story = { args: { tone: 'error', children: "L'e-mail n'est pas parti. Réessaie." } };
export const Success: Story = { args: { tone: 'success', children: 'E-mail envoyé. Regarde ta boîte.' } };
