import { Input } from '@alacarte/ui-native/components/input';
import { Label } from '@alacarte/ui-native/components/label';
import { Text } from '@alacarte/ui-native/components/text';
import { cn } from '@alacarte/ui-native/lib/utils';
import type { ReactNode } from 'react';
import { type TextInputProps, View } from 'react-native';

type Props = TextInputProps & {
  label: string;
  error?: string;
  /** Suffix slot, e.g. a spinner or a status icon (PROF-06). */
  right?: ReactNode;
};

export function TextField({ label, error, right, className, ...input }: Props) {
  return (
    <View className="gap-1.5">
      <Label className="text-muted-foreground">{label}</Label>
      <View className="justify-center">
        <Input
          accessibilityLabel={label}
          className={cn(error && 'border-destructive', right ? 'pr-12' : undefined, className)}
          {...input}
        />
        {right ? <View className="absolute right-3">{right}</View> : null}
      </View>
      {error ? <Text className="text-destructive text-sm">{error}</Text> : null}
    </View>
  );
}
