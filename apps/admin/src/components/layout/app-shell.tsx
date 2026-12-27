import { localized } from '@alacarte/domain';
import { readLanguage } from '@alacarte/i18n/browser';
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
import { LogoMark } from '@alacarte/ui/components/logo-mark';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@alacarte/ui/components/sheet';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@alacarte/ui/components/tooltip';
import { TypeIcon } from '@alacarte/ui/components/type-icon';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { Check, Home, LogOut, Menu, Moon, ShieldCheck, Sun, Users } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../lib/auth/auth-context';
import { useSchemaContext } from '../../lib/context/schema-context';
import { browserLanguage, setLanguage } from '../../lib/i18n';
import { useThemeMode } from '../../theme-context';

// Icon rail below xl, labelled sidebar from xl up (plan: docs/architecture/design-system-plan.md).
export function AppShell({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { user, signOut } = useAuth();
  const { mode, toggle } = useThemeMode();
  const { schemas } = useSchemaContext();
  const navigate = useNavigate();
  const [drawer, setDrawer] = useState(false);
  const [language, setLanguagePref] = useState(readLanguage);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  useEffect(() => setDrawer(false), [pathname]);

  const navContent = (
    <>
      <div className="mb-3 flex items-center gap-3 px-1 xl:px-2">
        <LogoMark size={40} />
        <span data-label className="hidden font-serif text-lg leading-tight xl:block">
          {t('appTitle')}
          <span className="block font-sans text-xs text-muted-foreground">{t('admin.admin')}</span>
        </span>
      </div>

      <NavItem href="/" label={t('admin.dashboard')} icon={<Home className="size-5" />} exact />

      <span
        data-label
        className="hidden px-4 pt-5 pb-1 text-xs font-medium text-muted-foreground xl:block"
      >
        {t('itemTypes')}
      </span>
      <hr className="my-2 xl:hidden" />
      {schemas.map((schema) => (
        <NavItem
          key={schema.name}
          href={`/items/${schema.name}`}
          label={localized(schema.plural_name, i18n.language)}
          icon={<TypeIcon icon={schema.icon} color={schema.color} />}
        />
      ))}

      <div className="flex-1" />

      <hr className="my-2 xl:hidden" />
      <NavItem href="/users" label={t('admin.users')} icon={<Users className="size-5" />} />
      <NavItem
        href="/schemas"
        label={t('admin.schemas')}
        icon={<ShieldCheck className="size-5" />}
      />

      <div className="mt-2 flex flex-col gap-1 border-t pt-3 xl:flex-row xl:items-center xl:justify-between">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t('admin.account')} title={user?.email}>
              <Avatar className="size-8">
                <AvatarImage src={user?.avatar || undefined} alt="" />
                <AvatarFallback>
                  {user?.display_name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || 'A'}
                </AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="right">
            <DropdownMenuLabel className="flex flex-col">
              <span>{user?.display_name || user?.email || t('admin.admin')}</span>
              {user?.email && (
                <span className="text-xs font-normal text-muted-foreground">{user.email}</span>
              )}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {user?.id && (
              <DropdownMenuItem
                onSelect={() => navigate({ to: '/users/$id', params: { id: String(user.id) } })}
              >
                {t('admin.myAccount')}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
              {t('displayLanguage')}
            </DropdownMenuLabel>
            {(['auto', 'fr', 'en'] as const).map((pref) => (
              <DropdownMenuItem
                key={pref}
                onSelect={() => {
                  setLanguagePref(pref);
                  setLanguage(pref);
                }}
              >
                {pref === 'auto'
                  ? t('automaticLanguage', {
                      detectedLanguage: t(browserLanguage === 'fr' ? 'french' : 'english'),
                    })
                  : t(pref === 'fr' ? 'french' : 'english')}
                {language === pref && <Check className="ml-auto" />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => signOut()}>
              <LogOut />
              {t('signOut')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="ghost"
          size="icon"
          onClick={toggle}
          aria-label={t('toggleTheme')}
          title={t('toggleTheme')}
        >
          {mode === 'light' ? <Moon /> : <Sun />}
        </Button>
      </div>
    </>
  );

  return (
    <TooltipProvider delayDuration={200}>
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t('skipToContent')}
      </a>
      <div className="flex min-h-screen">
        <nav
          aria-label={t('mainNavigation')}
          className="fixed inset-y-0 left-0 z-30 hidden w-16 flex-col gap-1 overflow-y-auto border-r bg-card px-2 py-3 md:flex xl:w-60 xl:px-3"
        >
          {navContent}
        </nav>

        <div className="fixed inset-x-0 top-0 z-30 flex h-14 items-center gap-2 border-b bg-card px-2 md:hidden">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('admin.menu')}
            onClick={() => setDrawer(true)}
          >
            <Menu />
          </Button>
          <span className="font-serif text-lg">{t('appTitle')}</span>
        </div>
        <Sheet open={drawer} onOpenChange={setDrawer}>
          <SheetContent side="left" closeLabel={t('close')} className="gap-1 px-3 py-3">
            <SheetTitle className="sr-only">{t('admin.menu')}</SheetTitle>
            <SheetDescription className="sr-only">{t('mainNavigation')}</SheetDescription>
            {/* biome-ignore lint/a11y/useKeyWithClickEvents: bubbles the click of a link, Enter on a link is a click */}
            <nav
              aria-label={t('mainNavigation')}
              onClick={(e) => (e.target as Element).closest('a') && setDrawer(false)}
              className="flex flex-1 flex-col gap-1 [&_[data-label]]:block [&_a]:justify-start [&_a]:px-4 [&_hr]:hidden"
            >
              {navContent}
            </nav>
          </SheetContent>
        </Sheet>

        <main
          id="main"
          className="min-h-screen flex-1 bg-background pt-14 md:ml-16 md:pt-0 xl:ml-60"
        >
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
          <span data-label className="hidden truncate xl:inline">
            {label}
          </span>
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right" className="xl:hidden">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
