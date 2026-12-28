import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { FocusPage } from './FocusPage';
import { FeedPreview } from '@/components/auth/FeedPreview';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/lib/i18n';

const meta: Meta = { title: 'frame/FocusPage', parameters: { layout: 'fullscreen' } };
export default meta;

function Page({ aside }: { aside?: boolean }) {
  const { t } = useTranslation();
  return (
    <FocusPage aside={aside ? <FeedPreview /> : undefined}>
      <h1 className="mb-lg text-display-lg">{t('guest.signIn')}</h1>
      <Button size="lg">{t('guest.signIn')}</Button>
    </FocusPage>
  );
}

export const Alone: StoryObj = { render: () => <Page /> };
export const WithAside: StoryObj = { render: () => <Page aside /> };
