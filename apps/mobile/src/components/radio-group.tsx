import { Text } from '@alacarte/ui-native/components/text';
import { cn } from '@alacarte/ui-native/lib/utils';
import { Pressable, View } from 'react-native';

type Option<T extends string> = { value: T; label: string; hint?: string };

/** Single choice list: the selected row has a filled radio. Rows are 44 px high. */
export function RadioGroup<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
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
            className="min-h-11 flex-row items-center gap-3 py-2"
          >
            <View
              className={cn(
                'size-5 items-center justify-center rounded-full border',
                selected ? 'border-primary' : 'border-input',
              )}
            >
              {selected ? <View className="bg-primary size-2.5 rounded-full" /> : null}
            </View>
            <View className="flex-1">
              <Text>{o.label}</Text>
              {o.hint ? <Text className="text-muted-foreground text-sm">{o.hint}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
