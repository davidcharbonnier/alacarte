import { Avatar, AvatarFallback, AvatarImage } from '@alacarte/ui/components/avatar';
import { Button } from '@alacarte/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@alacarte/ui/components/dropdown-menu';
import { cn } from '@alacarte/ui/lib/utils';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { Home, LogOut, Moon, ShieldCheck, Sun, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { useSchemaContext } from '../../lib/context/schema-context';
import { resolveIcon } from '../../lib/icons/icon-registry';
import { useThemeMode } from '../../theme-context';

export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const { mode, toggle } = useThemeMode();
  const { schemas } = useSchemaContext();
  const { location } = useRouterState();
  const navigate = useNavigate();

  const isActive = (href: string) =>
    location.pathname === href || (href !== '/' && location.pathname.startsWith(href));

  return (
    <div className="flex min-h-screen">
      <header className="fixed inset-x-0 top-0 z-30 flex h-16 items-center border-b bg-popover px-4">
        <div className="flex min-w-[216px] items-center gap-3 pr-6">
          <div className="flex size-8 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
            <ShieldCheck className="size-4" />
          </div>
          <span className="text-base font-medium">À la carte Admin</span>
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggle}
            aria-label={`Switch to ${mode === 'light' ? 'dark' : 'light'} mode`}
            title={`Switch to ${mode === 'light' ? 'dark' : 'light'} mode`}
          >
            {mode === 'light' ? <Moon /> : <Sun />}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Account"
                title={user?.email || 'Account'}
              >
                <Avatar className="size-9">
                  <AvatarImage src={user?.avatar || undefined} alt="" />
                  <AvatarFallback>
                    {user?.display_name?.[0]?.toUpperCase() ||
                      user?.email?.[0]?.toUpperCase() ||
                      'A'}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel className="flex flex-col">
                <span>{user?.display_name || user?.email || 'Admin'}</span>
                {user?.email && (
                  <span className="text-xs font-normal text-muted-foreground">{user.email}</span>
                )}
              </DropdownMenuLabel>
              {user?.is_admin && (
                <DropdownMenuLabel className="flex items-center gap-2 font-normal text-muted-foreground">
                  <ShieldCheck className="size-4 text-primary" />
                  Administrator
                </DropdownMenuLabel>
              )}
              <DropdownMenuSeparator />
              {user?.id && (
                <DropdownMenuItem
                  onSelect={() => navigate({ to: '/users/$id', params: { id: String(user.id) } })}
                >
                  My Account
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => signOut()}>
                <LogOut />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <nav className="fixed top-16 bottom-0 left-0 flex w-60 flex-col overflow-y-auto border-r bg-card px-3 pt-2">
        <DrawerItem href="/" icon={<Home />} label="Dashboard" active={isActive('/')} />

        <span className="px-3 pt-8 pb-2 text-xs font-medium text-muted-foreground">Item types</span>
        {schemas.map((schema) => {
          const Icon = resolveIcon(schema.icon);
          const href = `/items/${schema.name}`;
          return (
            <DrawerItem
              key={schema.name}
              href={href}
              icon={<Icon />}
              label={schema.plural_name}
              active={isActive(href)}
            />
          );
        })}

        <div className="flex-1" />

        <div className="py-3">
          <DrawerItem href="/users" icon={<Users />} label="Users" active={isActive('/users')} />
          <DrawerItem
            href="/schemas"
            icon={<ShieldCheck />}
            label="Schemas"
            active={isActive('/schemas')}
          />
        </div>
      </nav>

      <main className="ml-60 min-h-screen flex-1 bg-background pt-16">{children}</main>
    </div>
  );
}

function DrawerItem({
  href,
  icon,
  label,
  active,
}: {
  href: string;
  icon: ReactNode;
  label: string;
  active: boolean;
}) {
  return (
    <Link
      to={href}
      className={cn(
        'mb-0.5 flex min-h-12 items-center gap-3 rounded-full px-4 text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-5',
        active && 'bg-secondary font-semibold text-secondary-foreground hover:bg-secondary',
      )}
    >
      {icon}
      {label}
    </Link>
  );
}
