import type { LucideIcon } from 'lucide-react-native';
import type * as React from 'react';
import { View } from 'react-native';
import { cn } from '../lib/utils';
import { Icon } from './icon';
import { Text } from './text';

/**
 * Centered icon, title, body and action: load errors (`error`: destructive icon), coming soon,
 * empty lists. An illustration replaces the icon in ds.10.
 */
export function StatePanel({
  icon,
  title,
  body,
  action,
  error,
  className,
}: {
  icon: LucideIcon;
  title: string;
  body?: string;
  action?: React.ReactNode;
  error?: boolean;
  className?: string;
}) {
  return (
    <View className={cn('items-center gap-3 p-6', className)}>
      <Icon
        as={icon}
        className={cn('size-14', error ? 'text-destructive' : 'text-muted-foreground')}
      />
      <Text variant="h3" className="text-center text-xl">
        {title}
      </Text>
      {body ? <Text className="text-muted-foreground text-center">{body}</Text> : null}
      {action}
    </View>
  );
}
