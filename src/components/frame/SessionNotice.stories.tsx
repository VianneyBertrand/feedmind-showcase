import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AuthContext, useAuth } from '@/lib/auth/context';
import { SessionNotice } from './SessionNotice';

const meta: Meta<typeof SessionNotice> = { title: 'frame/SessionNotice', component: SessionNotice };
export default meta;

function Unreachable() {
  const auth = useAuth();
  return (
    <AuthContext value={{ ...auth, sessionUnreachable: true }}>
      <SessionNotice />
    </AuthContext>
  );
}

export const AccountUnreachable: StoryObj<typeof SessionNotice> = { render: () => <Unreachable /> };
