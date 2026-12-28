import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AuthForm } from './AuthForm';

const meta: Meta<typeof AuthForm> = { title: 'screens/Sign in', component: AuthForm, parameters: { who: 'guest' } };
export default meta;
type Story = StoryObj<typeof AuthForm>;

export const SignIn: Story = { args: { mode: 'sign-in' } };
export const SignUp: Story = { args: { mode: 'sign-up' } };
export const LinkExpired: Story = { args: { mode: 'sign-in', linkError: 'expired' } };
