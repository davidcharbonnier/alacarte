import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { radii, spacing, useTheme } from '../theme';
import { ConfirmDialog } from './confirm-dialog';
import { Icon } from './icon';
import { RadioGroup } from './radio-group';

/** Select input (FORM-03): a field that opens a modal list of the options. An optional field gets a "not specified" row. */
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
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const choices = required ? options : [{ value: '', label: t('notSpecified') }, ...options];
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ color: theme.mutedForeground }}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => setOpen(true)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderWidth: 1,
          borderColor: error ? theme.destructive : theme.input,
          borderRadius: radii.md,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm + 4,
        }}
      >
        <Text style={{ flex: 1, color: theme.foreground }}>
          {options.find((o) => o.value === value)?.label ?? ''}
        </Text>
        <Icon name="arrow-drop-down" color={theme.mutedForeground} />
      </Pressable>
      {error ? <Text style={{ color: theme.destructive }}>{error}</Text> : null}
      <ConfirmDialog
        visible={open}
        title={label}
        confirmLabel={t('close')}
        hideCancel
        onConfirm={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      >
        <ScrollView style={{ maxHeight: 320 }}>
          <RadioGroup
            options={choices}
            value={value}
            onChange={(v) => {
              onChange(v);
              setOpen(false);
            }}
          />
        </ScrollView>
      </ConfirmDialog>
    </View>
  );
}
