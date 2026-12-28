import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SettingsView } from './SettingsView';

const user = { id: 'u1', email: 'ada@example.com', name: 'Ada Lovelace', emailVerified: true };
const digestPrefs = { enabled: true, sendHour: 8, timezone: 'Europe/Paris' };

const meta: Meta<typeof SettingsView> = {
  title: 'screens/Settings',
  component: SettingsView,
  args: {
    user,
    tier: 'free',
    uiLocale: 'auto',
    signingOut: false,
    deleting: false,
    digestLoading: false,
    digestPrefs,
    onSignOut: () => {},
    onDeleteAccount: () => {},
    onChangeUiLocale: () => {},
    onSaveDigest: () => {},
  },
};
export default meta;
type Story = StoryObj<typeof SettingsView>;

export const Free: Story = {};
export const Pro: Story = { args: { tier: 'pro' } };
export const Premium: Story = { args: { tier: 'premium' } };
export const EmailOff: Story = { args: { digestPrefs: { ...digestPrefs, enabled: false } } };
export const AddressNotChecked: Story = { args: { user: { ...user, emailVerified: false } } };
export const Loading: Story = { args: { digestLoading: true, digestPrefs: { ...digestPrefs, enabled: false } } };
export const SigningOut: Story = { args: { signingOut: true } };
export const Deleting: Story = { args: { deleting: true } };
