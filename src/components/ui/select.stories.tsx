import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';

const meta: Meta = { title: 'ui/Select' };
export default meta;

function Hours(props: React.ComponentProps<typeof Select>) {
  return (
    <Select defaultValue="8" {...props}>
      <SelectTrigger aria-label="Heure">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {['7', '8', '9'].map((hour) => (
          <SelectItem key={hour} value={hour}>
            {hour}:00
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export const Closed: StoryObj = { render: () => <Hours /> };
export const Open: StoryObj = {
  render: () => <Hours defaultOpen />,
  // While the list is open, Radix hides the rest of the page, the trigger
  // included, and holds the focus inside the list: the trigger cannot be reached.
  parameters: { a11y: { config: { rules: [{ id: 'aria-hidden-focus', enabled: false }] } } },
};
export const Disabled: StoryObj = { render: () => <Hours disabled /> };
