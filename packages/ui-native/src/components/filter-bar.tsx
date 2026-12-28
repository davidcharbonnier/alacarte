import FilterX from 'lucide-react-native/icons/filter-x';
import FilterIcon from 'lucide-react-native/icons/list-filter';
import Search from 'lucide-react-native/icons/search';
import X from 'lucide-react-native/icons/x';
import type * as React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { cn } from '../lib/utils';
import { Button } from './button';
import { Icon } from './icon';
import { Input } from './input';
import { Text } from './text';

/**
 * Search box, filter toggle with the active count, the chips row (`children`, shown when
 * `expanded`) and a clear-all link (shown when `onClearAll` is set). Stateless: the screen owns
 * the filters. Labels come from the caller (i18n).
 */
export function FilterBar({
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
  leading,
  trailing,
  children,
  className,
}: {
  search: string;
  onSearchChange: (text: string) => void;
  /** Placeholder and accessibility label of the search box. */
  searchLabel: string;
  clearSearchLabel: string;
  /** Accessibility label of the toggle, with the count when there is one. */
  toggleLabel: string;
  /** Active filters, shown on the toggle. */
  count?: number;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  clearAllLabel: string;
  /** The clear-all link shows when this is set. */
  onClearAll?: () => void;
  /** Tabs: above the controls. */
  leading?: React.ReactNode;
  /** After the toggle (a refresh button). */
  trailing?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <View className={cn('gap-2', className)}>
      {leading}
      <View className="flex-row items-center gap-2">
        <View className="flex-1 justify-center">
          {/* Icon only reads size and color classes: position it through a wrapper. */}
          <View pointerEvents="none" className="absolute inset-y-0 left-3 z-10 justify-center">
            <Icon as={Search} className="text-muted-foreground size-5" />
          </View>
          <Input
            accessibilityLabel={searchLabel}
            placeholder={searchLabel}
            value={search}
            onChangeText={onSearchChange}
            autoCorrect={false}
            returnKeyType="search"
            className="pl-10 pr-11"
          />
          {search !== '' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={clearSearchLabel}
              hitSlop={6}
              onPress={() => onSearchChange('')}
              className="absolute right-0 size-11 items-center justify-center"
            >
              <Icon as={X} className="text-muted-foreground size-5" />
            </Pressable>
          )}
        </View>
        <View>
          <Button
            variant="outline"
            size="icon"
            accessibilityLabel={toggleLabel}
            accessibilityState={{ expanded }}
            onPress={() => onExpandedChange(!expanded)}
          >
            <Icon as={FilterIcon} />
          </Button>
          {count > 0 && (
            <View
              pointerEvents="none"
              className="bg-primary absolute -right-1 -top-1 size-5 items-center justify-center rounded-full"
            >
              <Text className="text-primary-foreground text-xs font-semibold">{count}</Text>
            </View>
          )}
        </View>
        {trailing}
      </View>
      {expanded && children ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row gap-2 py-1">{children}</View>
        </ScrollView>
      ) : null}
      {onClearAll ? (
        <Button
          variant="ghost"
          size="sm"
          // -ml-3 cancels the button's px-3 so the icon lines up with the search box edge (the hit area stays).
          className="-ml-3 self-start"
          onPress={onClearAll}
          accessibilityLabel={clearAllLabel}
        >
          <Icon as={FilterX} className="text-primary size-4" />
          <Text className="text-primary">{clearAllLabel}</Text>
        </Button>
      ) : null}
    </View>
  );
}
