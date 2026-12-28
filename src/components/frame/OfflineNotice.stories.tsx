import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { OfflineNotice } from './OfflineNotice';

const meta: Meta<typeof OfflineNotice> = { title: 'frame/OfflineNotice', component: OfflineNotice };
export default meta;

export const Offline: StoryObj<typeof OfflineNotice> = { args: { online: false } };
