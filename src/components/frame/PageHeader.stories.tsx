import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PageHeader } from './PageHeader';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/lib/i18n';

const meta: Meta = { title: 'frame/PageHeader' };
export default meta;

function Header({ full }: { full?: boolean }) {
  const { t } = useTranslation();
  return (
    <PageHeader
      title={t('nav.creators')}
      description={full ? t('feed.emptyNobody') : undefined}
      action={full ? <Button>{t('feed.addCreator')}</Button> : undefined}
    />
  );
}

export const TitleOnly: StoryObj = { render: () => <Header /> };
export const WithDescriptionAndAction: StoryObj = { render: () => <Header full /> };
