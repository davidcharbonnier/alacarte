import type { components } from '@alacarte/api-client';
import { CATEGORY_LABEL_KEYS, filterChips } from '@alacarte/domain';
import { Button } from '@alacarte/ui/components/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@alacarte/ui/components/dialog';
import { FilterBar } from '@alacarte/ui/components/filter-bar';
import { FilterChip } from '@alacarte/ui/components/filter-chip';
import { Check } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { filterCount, filtersActive, type ItemFilters } from '../lib/item-filters';
import { typeName } from '../lib/schemas';

type Schema = components['schemas']['SchemaSummary'];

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
  leading,
  trailing,
}: {
  schema: Schema;
  filters: ItemFilters;
  text: string;
  onText: (text: string) => void;
  onCategory: (key: string, value: string) => void;
  onPicture: () => void;
  onClear: () => void;
  leading?: ReactNode;
  trailing?: ReactNode;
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
        Object.fromEntries(Object.entries(CATEGORY_LABEL_KEYS).map(([k, key]) => [k, t(key)])),
      ),
    [schema.fields, t],
  );
  const dialog = chips.find((c) => c.key === open);
  const hint = t('searchItemsByName', {
    itemType: typeName(schema.name, schema.display_name, t).toLowerCase(),
  });
  const toggle = `${expanded ? t('hideFilters') : t('showFilters')}${count ? ` (${count})` : ''}`;
  return (
    <div className="mb-4">
      <FilterBar
        search={text}
        onSearchChange={onText}
        // The top bar has the search box from md up.
        searchClassName="md:hidden"
        leading={leading}
        trailing={trailing}
        searchLabel={hint}
        clearSearchLabel={t('clearSearch')}
        toggleLabel={toggle}
        count={count}
        expanded={expanded}
        onExpandedChange={setExpanded}
        clearAllLabel={t('clearAllFilters')}
        onClearAll={text !== '' || filtersActive(filters) ? onClear : undefined}
      >
        {chips.map((c) => {
          const value = filters.categories[c.key];
          return (
            <FilterChip
              key={c.key}
              label={c.label}
              value={c.options.find((o) => o.value === value)?.label}
              pressed={value !== undefined}
              aria-haspopup="dialog"
              onClick={() => setOpen(c.key)}
            />
          );
        })}
        <FilterChip
          label={t('withPictureFilter')}
          pressed={filters.hasPicture}
          onClick={onPicture}
        />
      </FilterBar>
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
