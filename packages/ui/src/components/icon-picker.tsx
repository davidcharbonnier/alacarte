import { ChevronsUpDown, Search } from 'lucide-react';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import { useRef, useState } from 'react';

import { cn } from '../lib/utils';
import { Button } from './button';
import { Input } from './input';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
import { iconLabel, TYPE_ICONS, TypeIcon } from './type-icon';

const COLUMNS = 6;

/**
 * Picks one name of the icon allowlist. Arrow keys move through the grid and select (radio group;
 * up and down jump one row), Enter, Escape or a click on an icon closes it; ArrowDown in the search
 * box enters the grid.
 */
function IconPicker({
  value,
  onValueChange,
  id,
  color,
  className,
}: {
  value?: string | null;
  onValueChange: (name: string) => void;
  id?: string;
  /** colour token name used to draw the icons */
  color?: string | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const grid = useRef<HTMLDivElement>(null);
  const q = query.trim().toLowerCase();
  const names = Object.keys(TYPE_ICONS).filter(
    (n) => !q || n.includes(q) || iconLabel(n).toLowerCase().includes(q),
  );

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setQuery('');
      }}
    >
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          className={cn('w-full justify-between font-normal', className)}
        >
          <span className="flex items-center gap-2">
            <TypeIcon icon={value} color={color} size={18} />
            {value && TYPE_ICONS[value] ? iconLabel(value) : 'Choose an icon'}
          </span>
          <ChevronsUpDown className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80" aria-label="Choose icon">
        <div className="relative mb-3">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Search icons"
            placeholder="Search icons"
            className="pl-9"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                const g = grid.current;
                (
                  g?.querySelector<HTMLElement>('[role=radio][data-state=checked]') ??
                  g?.querySelector<HTMLElement>('[role=radio]')
                )?.focus();
              }
            }}
          />
        </div>
        {names.length ? (
          <RadioGroupPrimitive.Root
            ref={grid}
            aria-label="Icons"
            value={value ?? ''}
            onValueChange={onValueChange}
            onKeyDown={(e) => e.key === 'Enter' && setOpen(false)}
            // Radix steps one radio per arrow; up and down move a whole row instead.
            onKeyDownCapture={(e) => {
              if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
              e.preventDefault();
              e.stopPropagation();
              const radios = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')];
              const at = radios.indexOf(document.activeElement as HTMLElement);
              const to = radios[at + (e.key === 'ArrowUp' ? -COLUMNS : COLUMNS)];
              // focusing alone would not select: Radix selects on the arrow's own click
              to?.focus();
              to?.click();
            }}
            className="grid max-h-64 grid-cols-6 gap-1 overflow-y-auto p-1"
          >
            {names.map((name) => (
              <RadioGroupPrimitive.Item
                key={name}
                value={name}
                aria-label={iconLabel(name)}
                title={iconLabel(name)}
                // detail > 0 is a real click; arrow keys also click, and must not close the list
                onClick={(e) => e.detail > 0 && setOpen(false)}
                className="flex size-11 items-center justify-center rounded-full outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground"
              >
                <TypeIcon icon={name} size={20} className="text-current" />
              </RadioGroupPrimitive.Item>
            ))}
          </RadioGroupPrimitive.Root>
        ) : (
          <p role="status" className="py-6 text-center text-sm text-muted-foreground">
            No icon matches “{query}”.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}

export { IconPicker };
