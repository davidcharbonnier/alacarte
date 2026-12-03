import type { components } from '@alacarte/api-client';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { Label } from '@alacarte/ui/components/label';
import { Textarea } from '@alacarte/ui/components/textarea';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { accentColor, resolveIcon } from '../lib/icons';
import { formatGrade, ratingErrors } from '../lib/ratings';
import { StarInput } from './star-input';

type Schema = components['schemas']['SchemaSummary'];

/** Context card of the rating screens: the item's type icon and name, `caption` above, `subtitle` below. */
export function RatingContext({
  schema,
  name,
  caption,
  subtitle,
}: {
  schema: Schema;
  name: string;
  caption?: string;
  subtitle: string;
}) {
  const Icon = resolveIcon(schema.icon);
  return (
    <Card>
      <CardContent className="flex items-center gap-4">
        <Icon
          className="size-8 shrink-0"
          style={{ color: accentColor(schema.color) ?? 'var(--muted-foreground)' }}
          aria-hidden
        />
        <div className="min-w-0">
          {caption && <p className="text-sm text-muted-foreground">{caption}</p>}
          <p className="truncate text-lg font-semibold">{name}</p>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * RATE-03/04/08: star input, notes, cancel and save. Save is enabled when the grade or trimmed note
 * differs from `initial` and the values are valid, so create (initial grade 0) needs a grade and
 * edit needs a change. `edit` shows the `unsavedChanges` hint while there are changes.
 */
export function RatingForm({
  initial,
  edit,
  busy,
  saveLabel,
  onSave,
  onCancel,
}: {
  initial: { grade: number; note: string };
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
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (changed && !errors.length && !busy) onSave({ grade, note: note.trim() });
      }}
    >
      <div className="flex flex-col gap-2">
        <Label>{t('yourRating')}</Label>
        <StarInput value={grade} onChange={setGrade} disabled={busy} />
        <p className="text-sm text-muted-foreground">
          {grade > 0 ? `${formatGrade(i18n.language, grade)}/5` : t('selectRating')}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="rating-note">{t('addNotes')}</Label>
        <Textarea
          id="rating-note"
          rows={4}
          value={note}
          disabled={busy}
          placeholder={t('notesHelper')}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      {changed && errors.length > 0 && (
        <p role="alert" className="text-sm text-destructive">
          {errors.map((key) => t(key)).join(', ')}
        </p>
      )}
      {edit && changed && (
        <p className="text-sm text-muted-foreground italic">{t('unsavedChanges')}</p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>
          {t('cancel')}
        </Button>
        <Button type="submit" disabled={busy || !changed || errors.length > 0}>
          {busy && <Loader2 className="animate-spin" />}
          {saveLabel}
        </Button>
      </div>
    </form>
  );
}
