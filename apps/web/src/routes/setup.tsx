import { createFileRoute } from '@tanstack/react-router';
import { Stub } from '../components/stub';
import { requireIncompleteProfile } from '../lib/auth/gate';

// PROF-01: no back button, no avatar. The form ships in a later slice.
export const Route = createFileRoute('/setup')({
  beforeLoad: ({ context }) => requireIncompleteProfile(context.queryClient),
  component: () => <Stub titleKey="completeYourProfile" />,
});
