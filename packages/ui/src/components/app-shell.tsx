import type { ReactNode } from 'react';

import type { LinkComponent } from '../lib/link';
import { cn } from '../lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip';

export type ShellItem = {
  id: string;
  label: string;
  href: string;
  icon: ReactNode;
  /** the current page (or section): `aria-current="page"` and the selected style */
  active?: boolean;
};

const itemClass = (active?: boolean) =>
  cn(
    'flex h-11 items-center justify-center gap-3 rounded-full text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring xl:justify-start xl:px-4',
    active && 'bg-secondary font-semibold text-secondary-foreground',
  );

/**
 * The signed-in frame. From `xl` (1280 px) a labelled sidebar, from `md` (768 px) an icon rail with
 * tooltips, below `md` three bottom `tabs`. `items` (Home), `types` (the active item types) and
 * `footerItems` (Profile) fill the sidebar and rail; `tabs` fill the bottom bar. `search` and
 * `actions` sit in the top bar, `aside` is the right column from `xl`. First tab stop: the skip link.
 */
function AppShell({
  brand,
  items,
  types = [],
  typesLabel,
  footerItems = [],
  tabs,
  navLabel,
  tabsLabel,
  skipLabel,
  search,
  actions,
  aside,
  linkComponent: Link = 'a',
  children,
}: {
  /** wordmark text, e.g. `À la carte` */
  brand: string;
  items: ShellItem[];
  types?: ShellItem[];
  /** heading of the types group in the sidebar */
  typesLabel: string;
  footerItems?: ShellItem[];
  tabs: ShellItem[];
  /** accessible names of the two navigation landmarks and of the skip link */
  navLabel: string;
  tabsLabel: string;
  skipLabel: string;
  /** top bar, from `md` up */
  search?: ReactNode;
  /** top bar, right side (user menu) */
  actions?: ReactNode;
  /** right column, from `xl` up */
  aside?: ReactNode;
  linkComponent?: LinkComponent;
  children: ReactNode;
}) {
  const navItem = (it: ShellItem) => (
    <Tooltip key={it.id}>
      <TooltipTrigger asChild>
        <Link
          href={it.href}
          aria-label={it.label}
          aria-current={it.active ? 'page' : undefined}
          className={itemClass(it.active)}
        >
          {it.icon}
          <span className="hidden truncate xl:inline">{it.label}</span>
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right" className="xl:hidden">
        {it.label}
      </TooltipContent>
    </Tooltip>
  );
  const mark = (
    <span
      aria-hidden
      className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary font-serif text-xl text-primary-foreground"
    >
      à
    </span>
  );
  return (
    <TooltipProvider delayDuration={200}>
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
      >
        {skipLabel}
      </a>
      <nav
        aria-label={navLabel}
        className="fixed inset-y-0 left-0 z-30 hidden w-16 flex-col gap-1 overflow-y-auto border-r bg-card px-2 py-3 md:flex xl:w-60 xl:px-3"
      >
        <div className="mb-3 flex items-center gap-3 px-1 xl:px-2">
          {mark}
          <span className="hidden font-serif text-lg xl:block">{brand}</span>
        </div>
        {items.map(navItem)}
        {types.length > 0 && (
          <>
            <span className="hidden px-4 pt-5 pb-1 text-xs font-medium text-muted-foreground xl:block">
              {typesLabel}
            </span>
            <hr className="my-2 xl:hidden" />
            {types.map(navItem)}
          </>
        )}
        <div className="flex-1" />
        {footerItems.map(navItem)}
      </nav>

      <div className="flex min-h-screen flex-col md:pl-16 xl:pl-60">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur md:px-6">
          <span className="flex items-center gap-2 font-serif text-lg md:hidden">
            {mark}
            {brand}
          </span>
          <div className="hidden min-w-0 flex-1 md:block">{search}</div>
          <div className="ml-auto flex items-center gap-2">{actions}</div>
        </header>
        <div className="flex flex-1">
          <main
            id="main"
            tabIndex={-1}
            className="min-w-0 flex-1 p-4 pb-24 outline-none md:p-6 md:pb-6"
          >
            {children}
          </main>
          {aside && <aside className="hidden w-80 shrink-0 border-l p-6 xl:block">{aside}</aside>}
        </div>
      </div>

      <nav
        aria-label={tabsLabel}
        className="fixed inset-x-0 bottom-0 z-30 grid h-16 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        {tabs.map((tab) => (
          <Link
            key={tab.id}
            href={tab.href}
            aria-current={tab.active ? 'page' : undefined}
            className={cn(
              'flex min-h-11 flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              tab.active && 'font-semibold text-primary',
            )}
          >
            {tab.icon}
            {tab.label}
          </Link>
        ))}
      </nav>
    </TooltipProvider>
  );
}

export { AppShell };
