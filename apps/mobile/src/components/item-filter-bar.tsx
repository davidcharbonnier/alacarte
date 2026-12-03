import { filterChips } from '@alacarte/domain';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { filterCount, filtersActive, type ItemFilters } from '../lib/item-filters';
import type { SchemaSummary } from '../lib/schemas';
import { radii, spacing, useTheme } from '../theme';
import { ConfirmDialog } from './confirm-dialog';
import { Icon } from './icon';
import { RadioGroup } from './radio-group';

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

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: selected ? theme.primary : theme.input,
        backgroundColor: selected ? theme.primary : 'transparent',
      }}
    >
      <Text style={{ color: selected ? theme.primaryForeground : theme.foreground }}>{label}</Text>
    </Pressable>
  );
}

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
  const theme = useTheme();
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
  const hint = t('searchItemsByName', { itemType: schema.display_name.toLowerCase() });
  return (
    <View style={{ padding: spacing.md, paddingBottom: 0, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            borderWidth: 1,
            borderColor: theme.input,
            borderRadius: radii.md,
            paddingHorizontal: spacing.md,
          }}
        >
          <Icon name="search" color={theme.mutedForeground} />
          <TextInput
            accessibilityLabel={hint}
            placeholder={hint}
            placeholderTextColor={theme.mutedForeground}
            value={text}
            onChangeText={onText}
            autoCorrect={false}
            returnKeyType="search"
            style={{ flex: 1, color: theme.foreground, paddingVertical: spacing.sm }}
          />
          {text !== '' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('clearSearch')}
              hitSlop={spacing.sm}
              onPress={() => onText('')}
            >
              <Icon name="close" color={theme.mutedForeground} />
            </Pressable>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${expanded ? t('hideFilters') : t('showFilters')}${count ? ` (${count})` : ''}`}
          accessibilityState={{ expanded }}
          onPress={() => setExpanded((e) => !e)}
          hitSlop={spacing.xs}
        >
          <Icon name="filter-list" />
          {count > 0 && (
            <View
              style={{
                position: 'absolute',
                top: -spacing.xs,
                right: -spacing.xs,
                minWidth: 16,
                height: 16,
                borderRadius: 8,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.primary,
              }}
            >
              <Text style={{ color: theme.primaryForeground, fontSize: 11 }}>{count}</Text>
            </View>
          )}
        </Pressable>
      </View>
      {expanded && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {chips.map((c) => {
              const value = filters.categories[c.key];
              const chosen = c.options.find((o) => o.value === value);
              return (
                <Chip
                  key={c.key}
                  label={chosen ? `${c.label}: ${chosen.label}` : c.label}
                  selected={value !== undefined}
                  onPress={() => setOpen(c.key)}
                />
              );
            })}
            <Chip
              label={t('withPictureFilter')}
              selected={filters.hasPicture}
              onPress={onPicture}
            />
          </View>
        </ScrollView>
      )}
      {(text !== '' || filtersActive(filters)) && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('clearAllFilters')}
          onPress={onClear}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}
        >
          <Icon name="filter-list-off" size={18} color={theme.primary} />
          <Text style={{ color: theme.primary }}>{t('clearAllFilters')}</Text>
        </Pressable>
      )}
      {/* FIL-05: choosing a row applies it and closes; "All" clears the category. */}
      <ConfirmDialog
        visible={!!dialog}
        title={t('filterBy', { category: dialog?.label })}
        confirmLabel={t('close')}
        hideCancel
        onConfirm={() => setOpen(undefined)}
        onCancel={() => setOpen(undefined)}
      >
        {dialog && (
          <ScrollView style={{ maxHeight: 320 }}>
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
      </ConfirmDialog>
    </View>
  );
}
