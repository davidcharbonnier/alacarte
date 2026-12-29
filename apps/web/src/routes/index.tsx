import { createFileRoute, redirect } from '@tanstack/react-router';
import { getToken } from '../lib/auth/session';
import { LandingPage } from '../pages/landing';

// Signed out: the landing (pre-rendered into index.html; French: routes/fr.tsx). Signed in: /home, which applies the profile gate.
export const Route = createFileRoute('/')({
  beforeLoad: () => {
    if (getToken()) throw redirect({ to: '/home' });
  },
  component: LandingPage,
});
