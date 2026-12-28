import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Input } from './input';
import { Label } from './label';
import { useTranslation } from '@/lib/i18n';

const meta: Meta = { title: 'ui/Input and Label' };
export default meta;

function Field(props: React.ComponentProps<typeof Input>) {
  const { t } = useTranslation();
  return (
    <div className="max-w-[360px] space-y-xs">
      <Label htmlFor="story-input">{t('feed.searchFeed')}</Label>
      <Input id="story-input" placeholder={t('feed.searchFeedPlaceholder')} {...props} />
    </div>
  );
}

export const Empty: StoryObj = { render: () => <Field /> };
export const Filled: StoryObj = { render: () => <Field defaultValue="Underscore" /> };
export const Invalid: StoryObj = { render: () => <Field defaultValue="Underscore" aria-invalid /> };
export const Disabled: StoryObj = { render: () => <Field disabled /> };
