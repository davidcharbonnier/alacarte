import { createFileRoute } from '@tanstack/react-router';
import { redirectIfSignedIn } from '../lib/auth/gate';
import { AuthPage } from '../pages/auth';

export const Route = createFileRoute('/auth')({
  beforeLoad: redirectIfSignedIn,
  component: AuthPage,
});
