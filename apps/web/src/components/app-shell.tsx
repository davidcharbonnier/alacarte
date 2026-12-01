import { Avatar, AvatarFallback, AvatarImage } from '@alacarte/ui/components/avatar';
import { Button } from '@alacarte/ui/components/button';
import { Outlet } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { $api } from '../lib/api';
import { signOut } from '../lib/auth/session';

// Validates the stored token on load: a 401 here signs the user out (see lib/api.ts).
export function AppShell() {
  const { t } = useTranslation();
  const { data: user } = $api.useQuery('get', '/api/user/me');
  const name = user?.display_name || user?.email;

  return (
    <div className="flex min-h-full flex-col bg-background text-foreground">
      <header className="flex h-14 items-center justify-between border-b bg-card px-4">
        <span className="text-lg font-semibold">{t('appTitle')}</span>
        <div className="flex items-center gap-3">
          {user && (
            <Avatar>
              <AvatarImage src={user.avatar} alt="" />
              <AvatarFallback>{name?.[0]?.toUpperCase()}</AvatarFallback>
            </Avatar>
          )}
          <span className="hidden text-sm sm:inline">{name}</span>
          <Button variant="outline" size="sm" onClick={signOut}>
            {t('signOut')}
          </Button>
        </div>
      </header>
      <main className="flex-1 p-4">
        <Outlet />
      </main>
    </div>
  );
}
