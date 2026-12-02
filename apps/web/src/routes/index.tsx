import { createFileRoute, redirect } from '@tanstack/react-router';

// The host root lands on /home, which applies the session gates.
export const Route = createFileRoute('/')({
  beforeLoad: () => {
    throw redirect({ to: '/home' });
  },
});
