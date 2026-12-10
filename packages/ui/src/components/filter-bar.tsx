import { FunnelX, ListFilter, Search, X } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '../lib/utils';
import { Button } from './button';
import { Input } from './input';

/**
 * Search box, a toggle (with the count of active filters) that reveals the `FilterChip`s given as
 * children, and a clear-all link. Stateless: the app owns the filters. `leading` (tabs) sits above
 * the controls on phones and left of them from `md`, so a hidden search box never leaves the toggle
 * alone on its row; `trailing` follows the toggle (a refresh button).
 */
function FilterBar({
  search,
  onSearchChange,
  searchLabel,
  clearSearchLabel,
  toggleLabel,
  count = 0,
  expanded,
  onExpandedChange,
  clearAllLabel,
  onClearAll,
  searchClassName,
  leading,
  trailing,
  children,
}: {
  search: string;
  onSearchChange: (text: string) => void;
  /** placeholder and accessible name of the search box */
  searchLabel: string;
  clearSearchLabel: string;
  /** accessible name of the toggle, with the count if the app wants it spoken */
  toggleLabel: string;
  /** active filters, shown on the toggle */
  count?: number;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  clearAllLabel: string;
  /** the clear-all link shows when this is set */
  onClearAll?: () => void;
  searchClassName?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        {leading && <div className="min-w-0">{leading}</div>}
        <div className="flex items-center gap-2 md:flex-1">
          <div className={cn('relative flex-1', searchClassName)}>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              aria-label={searchLabel}
              placeholder={searchLabel}
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              autoComplete="off"
              className="px-9 [&::-webkit-search-cancel-button]:hidden"
            />
            {search !== '' && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={clearSearchLabel}
                title={clearSearchLabel}
                className="absolute top-0 right-0"
                onClick={() => onSearchChange('')}
              >
                <X />
              </Button>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={toggleLabel}
            title={toggleLabel}
            aria-expanded={expanded}
            className="relative md:ml-auto"
            onClick={() => onExpandedChange(!expanded)}
          >
            <ListFilter />
            {count > 0 && (
              <span
                aria-hidden
                className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-primary text-[11px] text-primary-foreground"
              >
                {count}
              </span>
            )}
          </Button>
          {trailing}
        </div>
      </div>
      {expanded && <div className="flex flex-wrap gap-2">{children}</div>}
      {onClearAll && (
        <Button type="button" variant="link" className="self-start px-0" onClick={onClearAll}>
          <FunnelX />
          {clearAllLabel}
        </Button>
      )}
    </div>
  );
}

export { FilterBar };
