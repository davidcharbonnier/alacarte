import type { ReactNode } from 'react';
import { Text, TextInput, type TextInputProps, View } from 'react-native';
import { radii, spacing, useTheme } from '../theme';

type Props = TextInputProps & {
  label: string;
  error?: string;
  /** Suffix slot, e.g. a spinner or a status icon (PROF-06). */
  right?: ReactNode;
};

export function TextField({ label, error, right, style, ...input }: Props) {
  const theme = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ color: theme.mutedForeground }}>{label}</Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderWidth: 1,
          borderColor: error ? theme.destructive : theme.input,
          borderRadius: radii.md,
          paddingHorizontal: spacing.md,
        }}
      >
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={theme.mutedForeground}
          style={[{ flex: 1, color: theme.foreground, paddingVertical: spacing.sm + 4 }, style]}
          {...input}
        />
        {right}
      </View>
      {error ? <Text style={{ color: theme.destructive }}>{error}</Text> : null}
    </View>
  );
}
