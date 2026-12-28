import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Label } from './label';
import { Switch } from './switch';
import { useTranslation } from '@/lib/i18n';

const meta: Meta = { title: 'ui/Switch' };
export default meta;

function Toggle(props: React.ComponentProps<typeof Switch>) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-sm">
      <Switch id="story-switch" {...props} />
      <Label htmlFor="story-switch">{t('nav.favorites')}</Label>
    </div>
  );
}

export const Off: StoryObj = { render: () => <Toggle /> };
export const On: StoryObj = { render: () => <Toggle defaultChecked /> };
export const Disabled: StoryObj = { render: () => <Toggle disabled /> };
