import type { components } from '@alacarte/api-client';
import { filterChips } from '@alacarte/domain';
import { Button } from '@alacarte/ui/components/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@alacarte/ui/components/dialog';
import { Input } from '@alacarte/ui/components/input';
import { Check, FunnelX, ListFilter, Search, X } from 'lucide-react';
import { type ComponentProps, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { filterCount, filtersActive, type ItemFilters } from '../lib/item-filters';
import { typeName } from '../lib/schemas';

type Schema = components['schemas']['SchemaSummary'];

// FIL-04, I18N-06 (D-11): catalog key of the ten known category fields; any other field shows its
// schema label.
const CATEGORY_KEYS: Record<string, string> = {
  type: 'type',
  origin: 'origin',
  producer: 'producer',
  profile: 'profileLabel',
  color: 'colorLabel',
  country: 'country',
  region: 'region',
  roaster: 'roasterLabel',
  processing_method: 'processingMethodLabel',
  roast_level: 'roastLevelLabel',
};

function Chip({ selected, ...props }: { selected: boolean } & ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      size="sm"
      variant={selected ? 'default' : 'outline'}
      className="rounded-full"
      {...props}
    />
  );
}

/**
 * Search and filters of the item list (section 9, LIST-04): search box (FIL-01), filter toggle with
 * count (FIL-02), category chips (FIL-04/05), picture chip (FIL-07), clear all (FIL-03). Stateless
 * about the filters: `useItemFilters` owns them.
 */
export function ItemFilterBar({
  schema,
  filters,
  text,
  onText,
  onCategory,
  onPicture,
  onClear,
}: {
  schema: Schema;
  filters: ItemFilters;
  text: string;
  onText: (text: string) => void;
  onCategory: (key: string, value: string) => void;
  onPicture: () => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const count = filterCount(filters);
  // FIL-02: starts expanded when a filter is active.
  const [expanded, setExpanded] = useState(count > 0);
  const [open, setOpen] = useState<string>();
  const chips = useMemo(
    () =>
      filterChips(
        schema.fields,
        Object.fromEntries(Object.entries(CATEGORY_KEYS).map(([k, key]) => [k, t(key)])),
      ),
    [schema.fields, t],
  );
  const dialog = chips.find((c) => c.key === open);
  const hint = t('searchItemsByName', {
    itemType: typeName(schema.name, schema.display_name, t).toLowerCase(),
  });
  const toggle = `${expanded ? t('hideFilters') : t('showFilters')}${count ? ` (${count})` : ''}`;
  return (
    <div className="mb-4 flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            aria-label={hint}
            placeholder={hint}
            value={text}
            onChange={(e) => onText(e.target.value)}
            autoComplete="off"
            className="px-9 [&::-webkit-search-cancel-button]:hidden"
          />
          {text !== '' && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t('clearSearch')}
              title={t('clearSearch')}
              className="absolute top-0 right-0 size-10"
              onClick={() => onText('')}
            >
              <X />
            </Button>
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={toggle}
          title={toggle}
          aria-expanded={expanded}
          className="relative"
          onClick={() => setExpanded((e) => !e)}
        >
          <ListFilter />
          {count > 0 && (
            <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-primary text-[11px] text-primary-foreground">
              {count}
            </span>
          )}
        </Button>
      </div>
      {expanded && (
        <div className="flex flex-wrap gap-2">
          {chips.map((c) => {
            const value = filters.categories[c.key];
            const chosen = c.options.find((o) => o.value === value);
            return (
              <Chip
                key={c.key}
                selected={value !== undefined}
                aria-haspopup="dialog"
                onClick={() => setOpen(c.key)}
              >
                {chosen ? `${c.label}: ${chosen.label}` : c.label}
              </Chip>
            );
          })}
          <Chip selected={filters.hasPicture} aria-pressed={filters.hasPicture} onClick={onPicture}>
            {t('withPictureFilter')}
          </Chip>
        </div>
      )}
      {(text !== '' || filtersActive(filters)) && (
        <Button type="button" variant="link" className="self-start px-0" onClick={onClear}>
          <FunnelX />
          {t('clearAllFilters')}
        </Button>
      )}
      {/* FIL-05: choosing a row applies it and closes; "All" clears the category. */}
      <Dialog open={!!dialog} onOpenChange={(o) => o || setOpen(undefined)}>
        <DialogContent aria-describedby={undefined} closeLabel={t('close')}>
          <DialogHeader>
            <DialogTitle>{t('filterBy', { category: dialog?.label })}</DialogTitle>
          </DialogHeader>
          {dialog && (
            // Buttons, not radios: a radio group selects on every arrow key, which would apply and close at once.
            <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
              {[{ value: '', label: t('allFilterOption') }, ...dialog.options].map((o) => {
                const chosen = o.value === (filters.categories[dialog.key] ?? '');
                return (
                  <Button
                    key={o.value}
                    type="button"
                    variant="ghost"
                    aria-pressed={chosen}
                    className="justify-start font-normal"
                    onClick={() => {
                      onCategory(dialog.key, o.value);
                      setOpen(undefined);
                    }}
                  >
                    <Check className={chosen ? undefined : 'invisible'} aria-hidden />
                    {o.label}
                  </Button>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
