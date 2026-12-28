import '@alacarte/ui/styles.css';
import type { Preview } from '@storybook/react-vite';

// `.dark` on <html> is the app contract (packages/ui/AGENTS.md), so the toolbar toggles that class.
const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'Theme',
      toolbar: {
        icon: 'circlehollow',
        items: [
          { value: 'light', title: 'Light' },
          { value: 'dark', title: 'Dark' },
        ],
        dynamicTitle: true,
      },
    },
  },
  // `vitest.config.ts` runs every story once per theme.
  initialGlobals: { theme: import.meta.env.STORYBOOK_THEME ?? 'light' },
  decorators: [
    (Story, { globals }) => {
      document.documentElement.classList.toggle('dark', globals.theme === 'dark');
      return (
        <div className="bg-background p-6 text-foreground">
          <Story />
        </div>
      );
    },
  ],
  // Every story runs axe: violations show in the a11y panel, and `error` fails the story tests (`vitest.config.ts`).
  // The three page-level rules are off: a story is one component, not a page (the shell stories do have `main` and `h1`).
  parameters: {
    a11y: {
      test: 'error',
      config: {
        rules: [
          { id: 'landmark-one-main', enabled: false },
          { id: 'page-has-heading-one', enabled: false },
          { id: 'region', enabled: false },
        ],
      },
    },
    layout: 'fullscreen',
  },
};

export default preview;
