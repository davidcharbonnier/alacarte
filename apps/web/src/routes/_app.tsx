import { createFileRoute, redirect } from '@tanstack/react-router';
import { AppShell } from '../components/app-shell';
import { getToken } from '../lib/auth/session';

export const Route = createFileRoute('/_app')({
  beforeLoad: () => {
    if (!getToken()) throw redirect({ to: '/login' });
  },
  component: AppShell,
});
