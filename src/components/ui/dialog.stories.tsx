import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './dialog';
import { Button } from './button';
import { useTranslation } from '@/lib/i18n';
import { VIDEO } from '@/stories/fixtures';

const meta: Meta = { title: 'ui/Dialog' };
export default meta;

function Open({ variant }: { variant?: 'reader' }) {
  const { t } = useTranslation();
  return (
    <Dialog defaultOpen>
      <DialogContent variant={variant} className={variant ? 'p-lg' : undefined}>
        <DialogHeader>
          <DialogTitle>{VIDEO.title}</DialogTitle>
          <DialogDescription>{VIDEO.takeaway}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button>{t('summary.close')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export const Default: StoryObj = { render: () => <Open /> };
export const Reader: StoryObj = { render: () => <Open variant="reader" /> };
