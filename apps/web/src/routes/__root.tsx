import { Toaster } from '@alacarte/ui/components/sonner';
import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { ServerGate } from '../components/server-gate';

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: () => (
    <>
      <ServerGate>
        <Outlet />
      </ServerGate>
      <Toaster offset={{ bottom: 80 }} mobileOffset={{ bottom: 80 }} />
    </>
  ),
});
