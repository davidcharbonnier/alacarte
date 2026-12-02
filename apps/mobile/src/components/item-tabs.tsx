import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { type ItemTab, rememberedTab, rememberTab } from '../lib/items';
import type { SchemaSummary } from '../lib/schemas';
import { radii, spacing, useTheme } from '../theme';
import { AllItems } from './all-items';
import { Icon } from './icon';

const TABS: { key: ItemTab; label: string; icon: 'list' | 'bookmark' }[] = [
  { key: 'all', label: 'allItemsTab', icon: 'list' },
  { key: 'mine', label: 'myItemsTab', icon: 'bookmark' },
];

/** LIST-01 tab control: All / My list. The choice is remembered per type for the session (NAV-08). */
export function ItemTabs({ schema }: { schema: SchemaSummary }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [tab, setTab] = useState(() => rememberedTab(schema.name));
  const select = (next: ItemTab) => {
    rememberTab(schema.name, next);
    setTab(next);
  };
  return (
    <View style={{ flex: 1 }}>
      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: 'row',
          margin: spacing.md,
          marginBottom: 0,
          padding: spacing.xs,
          borderRadius: radii.lg,
          backgroundColor: theme.muted,
        }}
      >
        {TABS.map(({ key, label, icon }) => {
          const selected = key === tab;
          const color = selected ? theme.foreground : theme.mutedForeground;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityLabel={t(label)}
              accessibilityState={{ selected }}
              onPress={() => select(key)}
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.xs,
                paddingVertical: spacing.sm,
                borderRadius: radii.md,
                backgroundColor: selected ? theme.background : 'transparent',
              }}
            >
              <Icon name={icon} size={18} color={color} />
              <Text style={{ color, fontWeight: '500' }}>{t(label)}</Text>
            </Pressable>
          );
        })}
      </View>
      {/* One tab mounted at a time: a revisited tab shows its cached pages (CACHE-04). */}
      <AllItems key={tab} schema={schema} rated={tab === 'mine'} onExplore={() => select('all')} />
    </View>
  );
}
