import { Icon } from '@alacarte/ui-native/components/icon';
import { Text } from '@alacarte/ui-native/components/text';
import { cn } from '@alacarte/ui-native/lib/utils';
import type { LucideIcon } from 'lucide-react-native';
import Bookmark from 'lucide-react-native/icons/bookmark';
import List from 'lucide-react-native/icons/list';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useItemFilters } from '../lib/item-filters';
import { type ItemTab, rememberedTab, rememberTab } from '../lib/items';
import type { SchemaSummary } from '../lib/schemas';
import { ItemFeed } from './item-feed';
import { ItemFilterBar } from './item-filter-bar';

const TABS: { key: ItemTab; label: string; icon: LucideIcon }[] = [
  { key: 'all', label: 'allItemsTab', icon: List },
  { key: 'mine', label: 'myItemsTab', icon: Bookmark },
];

/**
 * LIST-01 tab control: All / My list, remembered per type for the session (NAV-08), and the
 * search and filter bar under it. The bar sits here, not in the tab body, so its state (and the
 * filters, FIL-10) survives a tab switch.
 */
export function ItemTabs({ schema }: { schema: SchemaSummary }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState(() => rememberedTab(schema.name));
  const f = useItemFilters(schema.name, schema.fields);
  const select = (next: ItemTab) => {
    rememberTab(schema.name, next);
    setTab(next);
  };
  return (
    <View className="flex-1">
      <View accessibilityRole="tablist" className="bg-muted m-4 mb-0 flex-row rounded-xl p-1">
        {TABS.map(({ key, label, icon }) => {
          const selected = key === tab;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityLabel={t(label)}
              accessibilityState={{ selected }}
              onPress={() => select(key)}
              className={cn(
                'min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-lg',
                selected && 'bg-background',
              )}
            >
              <Icon
                as={icon}
                className={cn('size-4', selected ? 'text-foreground' : 'text-muted-foreground')}
              />
              <Text
                className={cn(
                  'text-sm font-medium',
                  selected ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {t(label)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <ItemFilterBar
        schema={schema}
        filters={f.filters}
        text={f.text}
        onText={f.setText}
        onCategory={f.setCategory}
        onPicture={f.togglePicture}
        onClear={f.clear}
      />
      {/* One tab mounted at a time: a revisited tab shows its cached pages (CACHE-04). */}
      <ItemFeed
        key={tab}
        schema={schema}
        rated={tab === 'mine'}
        filters={f.filters}
        onClear={f.clear}
        onExplore={() => select('all')}
      />
    </View>
  );
}
