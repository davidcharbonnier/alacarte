import { Toaster } from '@alacarte/ui/components/sonner';
import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ServerGate } from '../components/server-gate';

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Root,
});

function Root() {
  const { t } = useTranslation();
  // The app is up: the pre-rendered landing (index.html) has done its job. Before paint, so the swap is not seen.
  useLayoutEffect(() => document.getElementById('prerender')?.remove(), []);
  return (
    <>
      <ServerGate>
        <Outlet />
      </ServerGate>
      <Toaster
        containerAriaLabel={t('notifications')}
        offset={{ bottom: 80 }}
        mobileOffset={{ bottom: 80 }}
      />
    </>
  );
}
