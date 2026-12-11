import { Icon } from '@alacarte/ui-native/components/icon';
import { Label } from '@alacarte/ui-native/components/label';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@alacarte/ui-native/components/sheet';
import { Text } from '@alacarte/ui-native/components/text';
import { cn } from '@alacarte/ui-native/lib/utils';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { RadioGroup } from './radio-group';

/** Select input (FORM-03): a field that opens a bottom sheet list of the options. An optional field gets a "not specified" row. */
export function SelectField({
  label,
  options,
  value,
  required,
  error,
  onChange,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  required: boolean;
  error?: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const choices = required ? options : [{ value: '', label: t('notSpecified') }, ...options];
  return (
    <View className="gap-1.5">
      <Label className="text-muted-foreground">{label}</Label>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => setOpen(true)}
        className={cn(
          'bg-background h-11 flex-row items-center rounded-md border px-3',
          error ? 'border-destructive' : 'border-input',
        )}
      >
        <Text className="flex-1">{options.find((o) => o.value === value)?.label ?? ''}</Text>
        <Icon as={ChevronDown} className="text-muted-foreground" />
      </Pressable>
      {error ? <Text className="text-destructive text-sm">{error}</Text> : null}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent closeLabel={t('close')}>
          <SheetHeader>
            <SheetTitle role="heading">{label}</SheetTitle>
          </SheetHeader>
          <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 320 }}>
            <RadioGroup
              options={choices}
              value={value}
              onChange={(v) => {
                onChange(v);
                setOpen(false);
              }}
            />
          </ScrollView>
        </SheetContent>
      </Sheet>
    </View>
  );
}
