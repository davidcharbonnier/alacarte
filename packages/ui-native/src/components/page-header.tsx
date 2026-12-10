import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import type * as React from 'react';
import { View } from 'react-native';
import { cn } from '../lib/utils';
import { Button } from './button';
import { Icon } from './icon';
import { Text } from './text';

/** Screen title row: optional back button (44 px), serif title, optional actions on the right. */
export function PageHeader({
  title,
  onBack,
  backLabel,
  actions,
  className,
}: {
  title: React.ReactNode;
  onBack?: () => void;
  /** Accessibility label of the back button; required with `onBack`. */
  backLabel?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <View className={cn('min-h-14 flex-row items-center gap-2', className)}>
      {onBack ? (
        <Button variant="ghost" size="icon" accessibilityLabel={backLabel} onPress={onBack}>
          <Icon as={ArrowLeft} />
        </Button>
      ) : null}
      <View className="flex-1">
        {typeof title === 'string' ? (
          <Text variant="h3" numberOfLines={1} className="text-2xl">
            {title}
          </Text>
        ) : (
          title
        )}
      </View>
      {actions}
    </View>
  );
}
