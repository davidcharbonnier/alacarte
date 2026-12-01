import { createFileRoute, redirect } from '@tanstack/react-router';
import { getToken } from '../lib/auth/session';
import { LoginPage } from '../pages/login';

export const Route = createFileRoute('/login')({
  beforeLoad: () => {
    if (getToken()) throw redirect({ to: '/' });
  },
  component: LoginPage,
});
