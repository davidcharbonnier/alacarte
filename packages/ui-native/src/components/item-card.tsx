import type * as React from 'react';
import { Pressable, View } from 'react-native';
import { cn } from '../lib/utils';
import { Text } from './text';

/**
 * Row of an item list: thumbnail, name, one highlighted line (`badge`), one muted line
 * (`subtitle`) and a right side (`aside`, e.g. rating badges). The whole row is the button; without `accessibilityLabel` the platform reads its text and the badges' labels.
 */
export function ItemCard({
  thumb,
  title,
  badge,
  subtitle,
  aside,
  onPress,
  accessibilityLabel,
  className,
}: {
  thumb: React.ReactNode;
  title: string;
  badge?: string;
  subtitle?: string;
  aside?: React.ReactNode;
  onPress: () => void;
  accessibilityLabel?: string;
  className?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      className={cn(
        'border-border bg-card active:bg-secondary min-h-11 flex-row items-center gap-3 rounded-xl border p-3',
        className,
      )}
    >
      {thumb}
      <View className="flex-1 gap-0.5">
        <Text numberOfLines={2} className="text-base font-bold">
          {title}
        </Text>
        {badge ? (
          <Text numberOfLines={1} className="text-primary text-sm font-medium">
            {badge}
          </Text>
        ) : null}
        {subtitle ? (
          <Text numberOfLines={1} className="text-muted-foreground text-sm">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {aside}
    </Pressable>
  );
}
