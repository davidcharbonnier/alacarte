import { createFileRoute, Outlet } from '@tanstack/react-router';
import { WebShell } from '../components/web-shell';
import { requireProfile } from '../lib/auth/gate';

// Signed-in screens with a complete profile: otherwise /auth or /setup (lib/auth/gate.ts). They share the app shell.
export const Route = createFileRoute('/_app')({
  beforeLoad: ({ context }) => requireProfile(context.queryClient),
  component: () => (
    <WebShell>
      <Outlet />
    </WebShell>
  ),
});
