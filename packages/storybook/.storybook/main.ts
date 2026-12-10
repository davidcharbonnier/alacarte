import type { StorybookConfig } from '@storybook/react-vite';
import tailwindcss from '@tailwindcss/vite';

const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../stories/**/*.stories.tsx'],
  addons: ['@storybook/addon-a11y'],
  core: { disableTelemetry: true },
  // The React Native Storybook (packages/storybook-native) is copied to dist/native by `build`: one static site.
  refs: (_config, { configType }) =>
    configType === 'PRODUCTION'
      ? { native: { title: 'Native (React Native)', url: './native' } }
      : {},
  viteFinal: (config) => ({ ...config, plugins: [...(config.plugins ?? []), tailwindcss()] }),
};

export default config;
