import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta: Meta = { title: 'Start here' };
export default meta;

export const Introduction: StoryObj = {
  render: () => (
    <article className="max-w-[60ch] space-y-md text-body-lg">
      <h1 className="text-display-lg">FeedMind components</h1>
      <p>Every shared component of the app, in each of its states, drawn with the code the site runs.</p>
      <p>
        The two menus of the toolbar change the theme and the language. The accessibility tab checks the story on
        screen: a problem there fails the checks.
      </p>
      <p>
        Nothing here reaches a database or a paid service. Videos come from the demo, the account and the answers of
        the database are made up.
      </p>
      <p>Colours, text styles and rules are described in DESIGN.md.</p>
    </article>
  ),
};
