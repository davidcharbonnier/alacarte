import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { TanStackRouterVite } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { landing } from './vite.landing';

const root = path.dirname(fileURLToPath(import.meta.url));

// Google Identity Services opens a popup that must keep a window.opener link to this page.
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin-allow-popups' };

export default defineConfig({
  root,
  plugins: [
    // Generates the committed src/routeTree.gen.ts from src/routes/ (same as apps/admin).
    TanStackRouterVite({
      routesDirectory: path.join(root, 'src/routes'),
      generatedRouteTree: path.join(root, 'src/routeTree.gen.ts'),
    }),
    react(),
    tailwindcss(),
    landing(root),
  ],
  resolve: { alias: { '@': path.resolve(root, './src') } },
  server: { port: 3001, host: true, headers },
  preview: { headers },
  build: { outDir: 'dist', sourcemap: false },
  test: {
    env: { VITE_API_URL: 'http://api.test', VITE_GOOGLE_CLIENT_ID: 'test-client-id' },
  },
});
