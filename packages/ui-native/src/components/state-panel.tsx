import type { LucideIcon } from 'lucide-react-native';
import type * as React from 'react';
import { View } from 'react-native';
import { cn } from '../lib/utils';
import { Icon } from './icon';
import { Illustration, type IllustrationName } from './illustration';
import { Text } from './text';

/**
 * Centered illustration (or small icon), title, body and action: load errors, coming soon, empty
 * lists. `illustration` draws the picture, with the item type's `typeIcon` and `typeColor` in its
 * slot; without it `icon` is shown (`error`: destructive icon).
 */
export function StatePanel({
  illustration,
  typeIcon,
  typeColor,
  icon,
  title,
  body,
  action,
  error,
  className,
}: {
  illustration?: IllustrationName;
  typeIcon?: string | null;
  typeColor?: string | null;
  icon?: LucideIcon;
  title: string;
  body?: string;
  action?: React.ReactNode;
  error?: boolean;
  className?: string;
}) {
  return (
    <View className={cn('items-center gap-3 p-6', className)}>
      {illustration ? (
        <Illustration name={illustration} icon={typeIcon} color={typeColor} />
      ) : icon ? (
        <Icon
          as={icon}
          className={cn('size-14', error ? 'text-destructive' : 'text-muted-foreground')}
        />
      ) : null}
      <Text variant="h3" className="text-center text-xl">
        {title}
      </Text>
      {body ? <Text className="text-muted-foreground text-center">{body}</Text> : null}
      {action}
    </View>
  );
}
