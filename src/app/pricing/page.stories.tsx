import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import PricingPage from './page';

const at = (query: Record<string, string>) => ({ nextjs: { appDirectory: true, navigation: { query } } });

const meta: Meta<typeof PricingPage> = { title: 'screens/Pricing', component: PricingPage };
export default meta;
type Story = StoryObj<typeof PricingPage>;

export const Visitor: Story = { parameters: { who: 'guest' } };
export const SignedIn: Story = {};
export const CreatorLimit: Story = { parameters: at({ reason: 'creators' }) };
export const PaymentFailed: Story = { parameters: at({ checkout: 'failed' }) };
