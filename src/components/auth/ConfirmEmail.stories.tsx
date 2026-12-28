import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ConfirmEmail } from './ConfirmEmail';
import { useTranslation } from '@/lib/i18n';

const meta: Meta = { title: 'account/ConfirmEmail' };
export default meta;

function Ask() {
  const { t } = useTranslation();
  const email = 'camille@example.com';
  return (
    <ConfirmEmail
      email={email}
      body={t('feed.confirmBody', { email })}
      button={t('feed.confirmButton')}
      sent={t('feed.confirmSent')}
    />
  );
}

export const Waiting: StoryObj = { render: () => <Ask /> };
