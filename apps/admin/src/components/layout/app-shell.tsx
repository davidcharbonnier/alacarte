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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@alacarte/ui/components/tooltip';
import { TypeIcon } from '@alacarte/ui/components/type-icon';
import { Link, useNavigate } from '@tanstack/react-router';
import { Home, LogOut, Moon, ShieldCheck, Sun, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { useSchemaContext } from '../../lib/context/schema-context';
import { useThemeMode } from '../../theme-context';

// Icon rail below xl, labelled sidebar from xl up (plan: docs/architecture/design-system-plan.md).
export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const { mode, toggle } = useThemeMode();
  const { schemas } = useSchemaContext();
  const navigate = useNavigate();
  const nextMode = mode === 'light' ? 'dark' : 'light';

  return (
    <TooltipProvider delayDuration={200}>
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <div className="flex min-h-screen">
        <nav
          aria-label="Main"
          className="fixed inset-y-0 left-0 z-30 flex w-16 flex-col gap-1 overflow-y-auto border-r bg-card px-2 py-3 xl:w-60 xl:px-3"
        >
          <div className="mb-3 flex items-center gap-3 px-1 xl:px-2">
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary font-serif text-xl text-primary-foreground"
            >
              à
            </span>
            <span className="hidden font-serif text-lg leading-tight xl:block">
              À la carte
              <span className="block font-sans text-xs text-muted-foreground">Admin</span>
            </span>
          </div>

          <NavItem href="/" label="Dashboard" icon={<Home className="size-5" />} exact />

          <span className="hidden px-4 pt-5 pb-1 text-xs font-medium text-muted-foreground xl:block">
            Item types
          </span>
          <hr className="my-2 xl:hidden" />
          {schemas.map((schema) => (
            <NavItem
              key={schema.name}
              href={`/items/${schema.name}`}
              label={schema.plural_name}
              icon={<TypeIcon icon={schema.icon} color={schema.color} />}
            />
          ))}

          <div className="flex-1" />

          <hr className="my-2 xl:hidden" />
          <NavItem href="/users" label="Users" icon={<Users className="size-5" />} />
          <NavItem href="/schemas" label="Schemas" icon={<ShieldCheck className="size-5" />} />

          <div className="mt-2 flex flex-col gap-1 border-t pt-3 xl:flex-row xl:items-center xl:justify-between">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Account" title={user?.email}>
                  <Avatar className="size-8">
                    <AvatarImage src={user?.avatar || undefined} alt="" />
                    <AvatarFallback>
                      {user?.display_name?.[0]?.toUpperCase() ||
                        user?.email?.[0]?.toUpperCase() ||
                        'A'}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="right">
                <DropdownMenuLabel className="flex flex-col">
                  <span>{user?.display_name || user?.email || 'Admin'}</span>
                  {user?.email && (
                    <span className="text-xs font-normal text-muted-foreground">{user.email}</span>
                  )}
                </DropdownMenuLabel>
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
            <Button
              variant="ghost"
              size="icon"
              onClick={toggle}
              aria-label={`Switch to ${nextMode} mode`}
              title={`Switch to ${nextMode} mode`}
            >
              {mode === 'light' ? <Moon /> : <Sun />}
            </Button>
          </div>
        </nav>

        <main id="main" className="ml-16 min-h-screen flex-1 bg-background xl:ml-60">
          {children}
        </main>
      </div>
    </TooltipProvider>
  );
}

function NavItem({
  href,
  icon,
  label,
  exact,
}: {
  href: string;
  icon: ReactNode;
  label: string;
  exact?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          to={href}
          activeOptions={{ exact }}
          aria-label={label}
          className="flex h-11 items-center justify-center gap-3 rounded-full text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring data-[status=active]:bg-secondary data-[status=active]:font-semibold data-[status=active]:text-secondary-foreground xl:justify-start xl:px-4"
        >
          {icon}
          <span className="hidden truncate xl:inline">{label}</span>
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right" className="xl:hidden">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
