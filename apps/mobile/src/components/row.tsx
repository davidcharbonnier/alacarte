import { Icon } from '@alacarte/ui-native/components/icon';
import { Text } from '@alacarte/ui-native/components/text';
import { cn } from '@alacarte/ui-native/lib/utils';
import type { LucideIcon } from 'lucide-react-native';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Card } from './card';

/** Tappable card row: icon, label, optional detail. `destructive` paints icon and label crimson. */
export function Row({
  icon,
  label,
  detail,
  destructive,
  onPress,
  busy,
}: {
  icon: LucideIcon;
  label: string;
  detail?: string;
  destructive?: boolean;
  onPress?: () => void;
  busy?: boolean;
}) {
  const tone = destructive ? 'text-destructive' : undefined;
  return (
    <Card onPress={onPress} busy={busy} accessibilityLabel={detail ? `${label}, ${detail}` : label}>
      <View className="flex-row items-center gap-4">
        <Icon as={icon} className={cn('text-muted-foreground', tone)} />
        <View className="flex-1">
          <Text className={tone}>{label}</Text>
          {detail ? <Text className="text-muted-foreground text-sm">{detail}</Text> : null}
        </View>
        {onPress ? <Icon as={ChevronRight} className="text-muted-foreground" /> : null}
      </View>
    </Card>
  );
}

/** Titled group of rows or cards. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <Text variant="h4" role="heading" className="text-primary">
        {title}
      </Text>
      {children}
    </View>
  );
}
