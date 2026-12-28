import type * as React from 'react';
import { Pressable, View } from 'react-native';
import { cn } from '../lib/utils';
import { ItemThumb } from './item-thumb';
import { Text } from './text';

/**
 * Row of an item list (the web twin's `list` variant): thumbnail (`image`, else the type `icon` in
 * its `color`), `name`, one highlighted line (`badge`), one muted line (`subtitle`) and a right side
 * (`aside`, e.g. rating badges). The whole row is the button; without `accessibilityLabel` the
 * platform reads its text and the badges' labels.
 */
export function ItemCard({
  name,
  image,
  icon,
  color,
  badge,
  subtitle,
  aside,
  onPress,
  accessibilityLabel,
  className,
}: {
  name: string;
  image?: string | null;
  icon?: string | null;
  color?: string | null;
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
      <ItemThumb src={image} icon={icon} color={color} size={60} />
      <View className="flex-1 gap-0.5">
        <Text numberOfLines={2} className="text-base font-bold">
          {name}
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
