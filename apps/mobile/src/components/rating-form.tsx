import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import { materialIconName } from '../lib/icons';
import { formatGrade, ratingErrors } from '../lib/ratings';
import { type SchemaSummary, schemaColor } from '../lib/schemas';
import { spacing, useTheme } from '../theme';
import { Button } from './button';
import { Card } from './card';
import { Icon } from './icon';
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
  const theme = useTheme();
  const [grade, setGrade] = useState(initial.grade);
  const [note, setNote] = useState(initial.note);
  const changed = grade !== initial.grade || note.trim() !== initial.note.trim();
  const errors = ratingErrors(grade, note);
  return (
    <Screen>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}
      >
        <Text
          accessibilityRole="header"
          style={{ color: theme.foreground, fontSize: 24, fontWeight: '600' }}
        >
          {title}
        </Text>
        <Card>{context}</Card>
        <View style={{ gap: spacing.sm }}>
          <Text style={{ color: theme.foreground, fontWeight: '600' }}>{t('yourRating')}</Text>
          <StarInput value={grade} onChange={setGrade} />
          <Text style={{ color: theme.mutedForeground }}>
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
          <Text accessibilityRole="alert" style={{ color: theme.destructive }}>
            {errors.map((key) => t(key)).join(', ')}
          </Text>
        )}
        {edit && changed && (
          <Text style={{ color: theme.mutedForeground, fontStyle: 'italic' }}>
            {t('unsavedChanges')}
          </Text>
        )}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm }}>
          <Button variant="text" label={t('cancel')} onPress={onCancel} disabled={busy} />
          <Button
            label={saveLabel}
            disabled={busy || !changed || errors.length > 0}
            onPress={() => onSave({ grade, note: note.trim() })}
          />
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
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Icon name={materialIconName(schema.icon)} size={32} color={schemaColor(schema.color)} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        {caption !== undefined && <Text style={{ color: theme.mutedForeground }}>{caption}</Text>}
        <Text style={{ color: theme.foreground, fontSize: 18, fontWeight: '600' }}>{name}</Text>
        <Text style={{ color: theme.mutedForeground }}>{subtitle}</Text>
      </View>
    </View>
  );
}
