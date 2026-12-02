import { createFileRoute } from '@tanstack/react-router';
import { requireIncompleteProfile } from '../lib/auth/gate';
import { SetupPage } from '../pages/setup';

// PROF-01: no back button, no avatar.
export const Route = createFileRoute('/setup')({
  beforeLoad: ({ context }) => requireIncompleteProfile(context.queryClient),
  component: SetupPage,
});
