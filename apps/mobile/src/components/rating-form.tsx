import { Button } from '@alacarte/ui-native/components/button';
import { Text } from '@alacarte/ui-native/components/text';
import { TypeIcon } from '@alacarte/ui-native/components/type-icon';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { formatGrade, ratingErrors } from '../lib/ratings';
import type { SchemaSummary } from '../lib/schemas';
import { Card } from './card';
import { Screen } from './screen';
import { StarInput } from './star-input';
import { TextField } from './text-field';

/**
 * Body of the rating create and edit screens (RATE-03/04/08): title, `context` card, star input,
 * notes, cancel and save. Save is enabled when the grade or trimmed note differs from `initial`
 * and the values are valid, so create (initial grade 0) needs a grade and edit needs a change.
 */
export function RatingForm({
  title,
  context,
  initial,
  edit,
  busy,
  saveLabel,
  onSave,
  onCancel,
}: {
  title: string;
  context: React.ReactNode;
  initial: { grade: number; note: string };
  /** Shows the `unsavedChanges` banner while there are changes. */
  edit?: boolean;
  busy?: boolean;
  saveLabel: string;
  onSave: (value: { grade: number; note: string }) => void;
  onCancel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [grade, setGrade] = useState(initial.grade);
  const [note, setNote] = useState(initial.note);
  const changed = grade !== initial.grade || note.trim() !== initial.note.trim();
  const errors = ratingErrors(grade, note);
  return (
    <Screen>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-4 pb-6"
      >
        <Text variant="h3">{title}</Text>
        <Card>{context}</Card>
        <View className="gap-2">
          <Text className="font-semibold">{t('yourRating')}</Text>
          <StarInput value={grade} onChange={setGrade} />
          <Text className="text-muted-foreground">
            {grade > 0 ? `${formatGrade(grade, i18n.language)}/5` : t('selectRating')}
          </Text>
        </View>
        <TextField
          label={t('addNotes')}
          value={note}
          onChangeText={setNote}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          placeholder={t('notesHelper')}
        />
        {changed && errors.length > 0 && (
          <Text accessibilityRole="alert" className="text-destructive">
            {errors.map((key) => t(key)).join(', ')}
          </Text>
        )}
        {edit && changed && (
          <Text className="text-muted-foreground italic">{t('unsavedChanges')}</Text>
        )}
        <View className="flex-row justify-end gap-2">
          <Button variant="ghost" onPress={onCancel} disabled={busy}>
            <Text>{t('cancel')}</Text>
          </Button>
          <Button
            disabled={busy || !changed || errors.length > 0}
            onPress={() => onSave({ grade, note: note.trim() })}
          >
            <Text>{saveLabel}</Text>
          </Button>
        </View>
      </ScrollView>
    </Screen>
  );
}

/** Context card of the rating screens: the item's type icon and name, `caption` above, `subtitle` below. */
export function RatingContext({
  schema,
  name,
  caption,
  subtitle,
}: {
  schema: SchemaSummary;
  name: string;
  caption?: string;
  subtitle: string;
}) {
  return (
    <View className="flex-row items-center gap-4">
      <TypeIcon icon={schema.icon} color={schema.color} size={24} tile />
      <View className="flex-1 gap-1">
        {caption !== undefined && <Text className="text-muted-foreground">{caption}</Text>}
        <Text className="text-lg font-semibold">{name}</Text>
        <Text className="text-muted-foreground">{subtitle}</Text>
      </View>
    </View>
  );
}
