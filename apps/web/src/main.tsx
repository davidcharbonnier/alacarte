import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { GoogleProvider } from './lib/auth/google';
import { startConnection } from './lib/connection';
import { i18n } from './lib/i18n';
import { followSystemTheme } from './lib/preferences';
import { queryClient, router } from './router';
import './main.css';

followSystemTheme();
startConnection();

// biome-ignore lint/style/noNonNullAssertion: index.html always has #root
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <GoogleProvider>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </GoogleProvider>
    </I18nextProvider>
  </StrictMode>,
);
