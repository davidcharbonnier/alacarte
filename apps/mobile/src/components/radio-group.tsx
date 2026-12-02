import { Pressable, Text, View } from 'react-native';
import { spacing, useTheme } from '../theme';
import { Icon } from './icon';

type Option<T extends string> = { value: T; label: string; hint?: string };

/** Single choice list: the selected row has a filled radio. */
export function RadioGroup<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  return (
    <View accessibilityRole="radiogroup">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(o.value)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              paddingVertical: spacing.sm,
            }}
          >
            <Icon
              name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
              color={selected ? theme.primary : theme.mutedForeground}
            />
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.foreground }}>{o.label}</Text>
              {o.hint ? <Text style={{ color: theme.mutedForeground }}>{o.hint}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
