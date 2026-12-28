import type { LucideIcon } from 'lucide-react-native';
import Star from 'lucide-react-native/icons/star';
import UserRound from 'lucide-react-native/icons/user-round';
import Users from 'lucide-react-native/icons/users';
import { View } from 'react-native';
import { cn } from '../lib/utils';
import { Icon } from './icon';
import { VARIANT_TEXT } from './star-rating';
import { Text } from './text';

type Variant = 'personal' | 'recommendation' | 'community';

const ICON: Record<Variant, LucideIcon> = {
  personal: UserRound,
  recommendation: Users,
  community: Star,
};

/**
 * A grade or a count with its meaning in colour and icon: `personal` (my rating), `recommendation`
 * (ratings shared with me), `community` (everyone's average). Pass the formatted `value`; `label`
 * says what the figure means to screen readers. `empty` greys it out.
 */
export function RatingBadge({
  variant,
  value,
  label,
  empty,
  className,
}: {
  variant: Variant;
  value: string;
  label: string;
  empty?: boolean;
  className?: string;
}) {
  const tone = empty ? 'text-muted-foreground' : VARIANT_TEXT[variant];
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      className={cn('flex-row items-center gap-1', className)}
    >
      <Icon as={ICON[variant]} className={cn('size-4', tone)} />
      <Text className={cn('text-sm font-semibold tabular-nums', tone)}>{value}</Text>
    </View>
  );
}
