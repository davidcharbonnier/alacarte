import { Text, View } from 'react-native';
import { spacing, useTheme } from '../theme';
import { Button } from './button';
import { Icon } from './icon';

/**
 * Centered icon + text (+ action) panel of the item list: load error (`error`: red icon, plain
 * text), coming soon and empty states (muted icon, bold title, optional muted `message`).
 */
export function StatePanel({
  icon,
  title,
  message,
  action,
  error,
}: {
  icon: React.ComponentProps<typeof Icon>['name'];
  title: string;
  message?: string;
  action?: { label: string; onPress: () => void };
  error?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        alignItems: 'center',
        gap: spacing.md,
        padding: spacing.md,
        paddingTop: spacing.xl,
      }}
    >
      <Icon name={icon} size={64} color={error ? theme.destructive : theme.mutedForeground} />
      <Text
        style={
          error
            ? { color: theme.foreground }
            : { color: theme.foreground, fontSize: 18, fontWeight: '600' }
        }
      >
        {title}
      </Text>
      {message !== undefined && (
        <Text style={{ color: theme.mutedForeground, textAlign: 'center' }}>{message}</Text>
      )}
      {action && <Button label={action.label} onPress={action.onPress} />}
    </View>
  );
}
