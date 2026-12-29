import { browserResolved, readLanguage } from '@alacarte/i18n/browser';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { getToken } from '../lib/auth/session';
import { i18n } from '../lib/i18n';
import { LandingPage } from '../pages/landing';

// The French landing, pre-rendered into fr.html (its own URL, so shared links get French cards).
// French on this page only, nothing saved; index.html's head script sends a saved English choice to `/`.
export const Route = createFileRoute('/fr')({
  beforeLoad: () => {
    if (getToken()) throw redirect({ to: '/home' });
    void i18n.changeLanguage('fr');
  },
  onLeave: () => void i18n.changeLanguage(browserResolved(readLanguage())),
  component: LandingPage,
});
