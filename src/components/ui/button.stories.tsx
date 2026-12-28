import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Loader2, X } from 'lucide-react';
import { Button } from './button';
import { useTranslation } from '@/lib/i18n';

const meta: Meta<typeof Button> = { title: 'ui/Button', component: Button };
export default meta;
type Story = StoryObj<typeof Button>;

function Row(props: Pick<React.ComponentProps<typeof Button>, 'variant'>) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-md">
      <Button {...props}>{t('guest.signIn')}</Button>
      <Button {...props} size="lg">{t('guest.signIn')}</Button>
      <Button {...props} size="icon" aria-label={t('summary.close')}>
        <X />
      </Button>
      <Button {...props} disabled>
        <Loader2 className="animate-spin" />
        {t('guest.signIn')}
      </Button>
    </div>
  );
}

export const Default: Story = { render: () => <Row /> };
export const Outline: Story = { render: () => <Row variant="outline" /> };
export const Ghost: Story = { render: () => <Row variant="ghost" /> };
export const Destructive: Story = { render: () => <Row variant="destructive" /> };
