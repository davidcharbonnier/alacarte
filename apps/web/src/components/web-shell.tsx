import { localized } from '@alacarte/domain';
import { AppShell, type ShellItem } from '@alacarte/ui/components/app-shell';
import { TypeIcon } from '@alacarte/ui/components/type-icon';
import { Link, useRouterState } from '@tanstack/react-router';
import { Compass, House, Search, User } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSchemas } from '../lib/schemas';
import { HomeRail } from './home-rail';
import { RouterLink } from './router-link';

const is = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** Top bar entry to the cross-type search page. */
function SearchLink() {
  const { t } = useTranslation();
  return (
    <Link
      to="/search"
      className="relative flex h-10 w-full items-center rounded-full border border-input bg-background pr-4 pl-9 text-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Search aria-hidden className="absolute left-3 size-4" />
      {t('searchAllTypes')}
    </Link>
  );
}

/**
 * `AppShell` wired to the app: nav items, the active item types, the router link and
 * the top bar search. Wraps every signed-in route (`routes/_app.tsx`).
 */
export function WebShell({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const schemas = (useSchemas().data?.schemas ?? []).filter((s) => s.is_active);

  const home: ShellItem = {
    id: 'home',
    label: t('home'),
    href: '/home',
    icon: <House className="size-5" />,
    active: is(pathname, '/home'),
  };
  const profile: ShellItem = {
    id: 'profile',
    label: t('profile'),
    href: '/settings',
    icon: <User className="size-5" />,
    active: is(pathname, '/settings') || is(pathname, '/privacy'),
  };
  // Phones: the type chooser; a type page and the search keep the tab lit.
  const browse: ShellItem = {
    id: 'browse',
    label: t('browse'),
    href: '/browse',
    icon: <Compass className="size-5" />,
    active: is(pathname, '/browse') || is(pathname, '/items') || is(pathname, '/search'),
  };
  const types = schemas.map<ShellItem>((s) => ({
    id: s.name,
    label: localized(s.display_name, i18n.language),
    href: `/items/${s.name}`,
    icon: <TypeIcon icon={s.icon} color={s.color} />,
    active: is(pathname, `/items/${s.name}`),
  }));

  return (
    <AppShell
      brand={t('appTitle')}
      items={[home]}
      types={types}
      typesLabel={t('itemTypes')}
      footerItems={[profile]}
      tabs={[home, browse, profile]}
      navLabel={t('mainNavigation')}
      tabsLabel={t('mainNavigation')}
      skipLabel={t('skipToContent')}
      linkComponent={RouterLink}
      search={
        is(pathname, '/search') ? undefined : (
          <div className="max-w-md">
            <SearchLink />
          </div>
        )
      }
      aside={is(pathname, '/home') ? <HomeRail /> : undefined}
    >
      {children}
    </AppShell>
  );
}
