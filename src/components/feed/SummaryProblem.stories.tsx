import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SummaryProblem } from './SummaryProblem';
import { API_ERROR_CODES } from '@/types/api';

const meta: Meta<typeof SummaryProblem> = { title: 'feed/SummaryProblem', component: SummaryProblem };
export default meta;
type Story = StoryObj<typeof SummaryProblem>;

const problem = (code: string) => ({ error: { code, message: 'Le résumé n’a pas pu être écrit.' } });

export const FreeLimit: Story = { args: problem(API_ERROR_CODES.QUOTA_EXCEEDED) };
export const VisitorLimit: Story = { args: problem(API_ERROR_CODES.QUOTA_EXCEEDED), parameters: { who: 'guest' } };
export const ShortsLimit: Story = { args: problem(API_ERROR_CODES.SHORTS_LIMIT) };
export const EmailNotChecked: Story = {
  args: problem(API_ERROR_CODES.EMAIL_NOT_VERIFIED),
  parameters: { who: 'unverified' },
};
