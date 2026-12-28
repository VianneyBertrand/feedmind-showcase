import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta: Meta = { title: 'Spacing' };
export default meta;

// The scale of globals.css. Written out because Tailwind only builds whole class names.
const SPACES = [
  ['xxs', 'w-xxs', '4px'],
  ['xs', 'w-xs', '8px'],
  ['sm', 'w-sm', '12px'],
  ['md', 'w-md', '16px'],
  ['lg', 'w-lg', '24px'],
  ['xl', 'w-xl', '32px'],
  ['xxl', 'w-xxl', '48px'],
  ['section', 'w-section', '64px'],
  ['page-top', 'w-page-top', '96px'],
];

const RADII = ['rounded-sm', 'rounded-md', 'rounded-lg', 'rounded-xl', 'rounded-full'];

export const Scale: StoryObj = {
  render: () => (
    <div className="space-y-xxl">
      <section className="space-y-md">
        <h1 className="text-display-md">Spacing</h1>
        <ul className="space-y-sm">
          {SPACES.map(([name, width, value]) => (
            <li key={name} className="flex items-center gap-md text-body-lg">
              <span className="w-section shrink-0">{name}</span>
              <span className="w-section shrink-0 text-muted-foreground">{value}</span>
              <span className={`h-md shrink-0 bg-foreground ${width}`} />
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-md">
        <h2 className="text-display-md">Corners</h2>
        <ul className="flex flex-wrap gap-md">
          {RADII.map((radius) => (
            <li key={radius} className="space-y-xs text-body text-muted-foreground">
              <span className={`block size-section border border-input bg-muted ${radius}`} />
              {radius}
            </li>
          ))}
        </ul>
      </section>
    </div>
  ),
};
