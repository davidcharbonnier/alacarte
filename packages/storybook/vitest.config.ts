import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

const configDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '.storybook');

// Every story runs once per theme in headless Chromium; an axe violation fails it (`a11y.test: 'error'`).
export default defineConfig({
  // Found late, these make Vite reload mid-run on a cold cache (always the case in CI).
  optimizeDeps: { include: ['react/jsx-dev-runtime'] },
  test: {
    projects: ['light', 'dark'].map((theme) => ({
      extends: true,
      plugins: [storybookTest({ configDir })],
      define: { 'import.meta.env.STORYBOOK_THEME': JSON.stringify(theme) },
      test: {
        name: theme,
        browser: {
          enabled: true,
          headless: true,
          provider: playwright(),
          instances: [{ browser: 'chromium' }],
        },
      },
    })),
  },
});
