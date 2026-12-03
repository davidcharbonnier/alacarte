import type { ComponentProps, ReactNode } from 'react';
import { Text, View } from 'react-native';
import { spacing, useTheme } from '../theme';
import { Card } from './card';
import { Icon } from './icon';

/** Tappable card row: icon, label, optional detail. */
export function Row({
  icon,
  label,
  detail,
  color,
  onPress,
  busy,
}: {
  icon: ComponentProps<typeof Icon>['name'];
  label: string;
  detail?: string;
  color?: string;
  onPress?: () => void;
  busy?: boolean;
}) {
  const theme = useTheme();
  return (
    <Card onPress={onPress} busy={busy} accessibilityLabel={detail ? `${label}, ${detail}` : label}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Icon name={icon} color={color ?? theme.mutedForeground} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: color ?? theme.foreground }}>{label}</Text>
          {detail ? <Text style={{ color: theme.mutedForeground }}>{detail}</Text> : null}
        </View>
        {onPress ? <Icon name="chevron-right" color={theme.mutedForeground} /> : null}
      </View>
    </Card>
  );
}

/** Titled group of rows or cards. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ color: theme.primary, fontWeight: '600' }}>
        {title}
      </Text>
      {children}
    </View>
  );
}
