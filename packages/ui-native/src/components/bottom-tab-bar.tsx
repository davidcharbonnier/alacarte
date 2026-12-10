import type { LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { cn } from '../lib/utils';
import { Icon } from './icon';
import { Text } from './text';

export type BottomTab = {
  key: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  onPress: () => void;
};

/** Bottom navigation of the phone layout (the mobile part of `AppShell`): up to five tabs, 56 px high. `bottomInset` is the safe-area inset. */
export function BottomTabBar({
  tabs,
  bottomInset = 0,
}: {
  tabs: BottomTab[];
  bottomInset?: number;
}) {
  return (
    <View
      accessibilityRole="tablist"
      className="border-border bg-card flex-row border-t"
      style={{ paddingBottom: bottomInset }}
    >
      {tabs.map(({ key, label, icon, active, onPress }) => (
        <Pressable
          key={key}
          accessibilityRole="tab"
          accessibilityLabel={label}
          accessibilityState={{ selected: active }}
          onPress={onPress}
          className="min-h-14 flex-1 items-center justify-center gap-0.5 py-1.5"
        >
          <View
            className={cn(
              'h-7 w-14 items-center justify-center rounded-full',
              active && 'bg-secondary',
            )}
          >
            <Icon
              as={icon}
              className={cn('size-5', active ? 'text-primary' : 'text-muted-foreground')}
            />
          </View>
          <Text
            className={cn('text-xs font-medium', active ? 'text-primary' : 'text-muted-foreground')}
          >
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
