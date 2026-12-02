import { createFileRoute, Outlet } from '@tanstack/react-router';
import { requireProfile } from '../lib/auth/gate';

// Signed-in screens with a complete profile: otherwise /auth or /setup (lib/auth/gate.ts).
export const Route = createFileRoute('/_app')({
  beforeLoad: ({ context }) => requireProfile(context.queryClient),
  component: Outlet,
});
