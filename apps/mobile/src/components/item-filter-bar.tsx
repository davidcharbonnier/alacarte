import { CATEGORY_LABEL_KEYS, filterChips, typeName } from '@alacarte/domain';
import { Chip } from '@alacarte/ui-native/components/chip';
import { FilterBar } from '@alacarte/ui-native/components/filter-bar';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@alacarte/ui-native/components/sheet';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { filterCount, filtersActive, type ItemFilters } from '../lib/item-filters';
import type { SchemaSummary } from '../lib/schemas';
import { RadioGroup } from './radio-group';

/**
 * Search and filters of the item list (section 9): search box (FIL-01), filter toggle with count
 * (FIL-02), clear all (FIL-03), then category chips (FIL-04/05) and the picture chip (FIL-07).
 * Stateless about the filters: `useItemFilters` owns them.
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
  schema: SchemaSummary;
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
        Object.fromEntries(Object.entries(CATEGORY_LABEL_KEYS).map(([k, key]) => [k, t(key)])),
      ),
    [schema.fields, t],
  );
  const dialog = chips.find((c) => c.key === open);
  const hint = t('searchItemsByName', {
    itemType: typeName(schema.name, schema.display_name, t).toLowerCase(),
  });
  return (
    <FilterBar
      className="p-4 pb-0"
      value={text}
      onChangeText={onText}
      placeholder={hint}
      clearSearchLabel={t('clearSearch')}
      toggleLabel={`${expanded ? t('hideFilters') : t('showFilters')}${count ? ` (${count})` : ''}`}
      count={count}
      expanded={expanded}
      onToggle={() => setExpanded((e) => !e)}
      clearLabel={t('clearAllFilters')}
      onClear={text !== '' || filtersActive(filters) ? onClear : undefined}
    >
      {chips.map((c) => {
        const value = filters.categories[c.key];
        const chosen = c.options.find((o) => o.value === value);
        return (
          <Chip
            key={c.key}
            label={chosen ? `${c.label}: ${chosen.label}` : c.label}
            pressed={value !== undefined}
            onPress={() => setOpen(c.key)}
          />
        );
      })}
      <Chip label={t('withPictureFilter')} pressed={filters.hasPicture} onPress={onPicture} />
      {/* FIL-05: choosing a row applies it and closes; "All" clears the category. */}
      <Sheet open={!!dialog} onOpenChange={(o) => !o && setOpen(undefined)}>
        <SheetContent closeLabel={t('close')}>
          <SheetHeader>
            <SheetTitle role="heading">{t('filterBy', { category: dialog?.label })}</SheetTitle>
          </SheetHeader>
          {dialog && (
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 320 }}>
              <RadioGroup
                value={filters.categories[dialog.key] ?? ''}
                options={[
                  { value: '', label: t('allFilterOption') },
                  ...dialog.options.map((o) => ({ value: o.value, label: o.label })),
                ]}
                onChange={(value) => {
                  onCategory(dialog.key, value);
                  setOpen(undefined);
                }}
              />
            </ScrollView>
          )}
        </SheetContent>
      </Sheet>
    </FilterBar>
  );
}
