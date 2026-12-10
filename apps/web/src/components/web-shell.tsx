import { AppShell, type ShellItem } from '@alacarte/ui/components/app-shell';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@alacarte/ui/components/dropdown-menu';
import { Input } from '@alacarte/ui/components/input';
import { TypeIcon } from '@alacarte/ui/components/type-icon';
import { useNavigate, useParams, useRouterState } from '@tanstack/react-router';
import { Compass, House, Search, User } from 'lucide-react';
import { createContext, type ReactNode, useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { typeName, useSchemas } from '../lib/schemas';
import { HomeRail } from './home-rail';
import { RouterLink } from './router-link';
import { UserMenu } from './user-menu';

const SlotContext = createContext<HTMLElement | null>(null);

/** The item list's search box, shown in the shell's top bar from md up (the page's own box covers phones). */
export function TopBarSearch({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (text: string) => void;
  label: string;
}) {
  const slot = useContext(SlotContext);
  return (
    slot &&
    createPortal(
      <search className="relative block">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          aria-label={label}
          placeholder={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
          className="px-9"
        />
      </search>,
      slot,
    )
  );
}

const is = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** Top bar search where the page has none (Home, a detail page): it asks for a type first. */
function TypeSearch() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const schemas = (useSchemas().data?.schemas ?? []).filter((s) => s.is_active);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={schemas.length === 0}
        className="relative flex h-10 w-full items-center rounded-full border border-input bg-background pr-4 pl-9 text-left text-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      >
        <Search aria-hidden className="absolute left-3 size-4" />
        {t('searchInType')}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {schemas.map((s) => (
          <DropdownMenuItem
            key={s.name}
            onSelect={() => navigate({ to: '/items/$itemType', params: { itemType: s.name } })}
          >
            <TypeIcon icon={s.icon} color={s.color} />
            {typeName(s.name, s.display_name, t)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * `AppShell` wired to the app: nav items, the active item types, the router link, the user menu and
 * the top bar search. Wraps every signed-in route (`routes/_app.tsx`).
 */
export function WebShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const current = useParams({ strict: false }).itemType;
  const schemas = (useSchemas().data?.schemas ?? []).filter((s) => s.is_active);
  const active = schemas.find((s) => s.name === current);
  // The list page puts its own search box into the top bar (`TopBarSearch`).
  const onList = !!active && pathname.replace(/\/$/, '') === `/items/${active.name}`;
  const [slot, setSlot] = useState<HTMLElement | null>(null);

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
  // Phones: the type chooser; a type page keeps the tab lit.
  const browse: ShellItem = {
    id: 'browse',
    label: t('browse'),
    href: '/browse',
    icon: <Compass className="size-5" />,
    active: is(pathname, '/browse') || is(pathname, '/items'),
  };
  const types = schemas.map<ShellItem>((s) => ({
    id: s.name,
    label: typeName(s.name, s.display_name, t),
    href: `/items/${s.name}`,
    icon: <TypeIcon icon={s.icon} color={s.color} />,
    active: is(pathname, `/items/${s.name}`),
  }));

  return (
    <SlotContext.Provider value={slot}>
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
          <div ref={setSlot} className="max-w-md">
            {!onList && <TypeSearch />}
          </div>
        }
        actions={<UserMenu />}
        aside={is(pathname, '/home') ? <HomeRail /> : undefined}
      >
        {children}
      </AppShell>
    </SlotContext.Provider>
  );
}
