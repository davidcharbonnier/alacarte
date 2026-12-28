import '@alacarte/tokens/fonts.css';
import './global.css';
import { PortalHost } from '@rn-primitives/portal';
import type { Preview } from '@storybook/react-native-web-vite';
import { View } from 'react-native';
import { Uniwind } from 'uniwind';

// Uniwind toggles the `dark` theme itself (the native app contract, see packages/ui-native/AGENTS.md).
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
      Uniwind.setTheme(globals.theme === 'dark' ? 'dark' : 'light');
      return (
        <View className="bg-background min-h-screen p-6">
          <Story />
          <PortalHost />
        </View>
      );
    },
  ],
  // Every story runs axe: violations show in the a11y panel, and `error` fails the story tests (`vitest.config.ts`).
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
};

export default preview;
