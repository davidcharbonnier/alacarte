import { Pressable, Text } from 'react-native';
import { useTheme } from '../theme';

export function Button({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={{
        backgroundColor: theme.primary,
        opacity: disabled ? 0.5 : 1,
        borderRadius: 24,
        paddingHorizontal: 24,
        paddingVertical: 12,
      }}
    >
      <Text style={{ color: theme.primaryForeground, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}
