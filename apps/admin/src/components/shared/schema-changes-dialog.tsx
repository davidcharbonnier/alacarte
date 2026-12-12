import { type LocalizedText, localized, type SchemaField } from '@alacarte/domain';
import { Button } from '@alacarte/ui/components/button';
import { Checkbox } from '@alacarte/ui/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@alacarte/ui/components/dialog';
import { Input } from '@alacarte/ui/components/input';
import { Label } from '@alacarte/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@alacarte/ui/components/select';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/** An option the edit removes: its items need another option, or none. */
export type RemovedOption = { field: SchemaField; slug: string; label: LocalizedText };
/** The body parts that rewrite items (`replacements`, `defaults` of the update body). */
export type ItemChanges = {
  replacements: Record<string, Record<string, string | null>>;
  defaults: Record<string, unknown>;
};

const NONE = '__none__';

/** Asks what happens to the items of removed options and of fields that become required. */
export function SchemaChangesDialog({
  removed,
  required,
  unsaved,
  onCancel,
  onConfirm,
}: {
  removed: RemovedOption[];
  /** Fields the edit makes required (new or switched). */
  required: SchemaField[];
  /** A touched field has options not saved yet: they cannot be picked here. */
  unsaved: boolean;
  onCancel: () => void;
  onConfirm: (changes: ItemChanges) => void;
}) {
  const { t, i18n } = useTranslation();
  const lng = i18n.language;
  const kept = (f: SchemaField, slug: string) => f.options.filter((o) => o.value !== slug);
  const [targets, setTargets] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      removed.map((r) => [`${r.field.key}/${r.slug}`, kept(r.field, r.slug)[0]?.value ?? NONE]),
    ),
  );
  const [defaults, setDefaults] = useState<Record<string, unknown>>({});

  const confirm = () => {
    const replacements: ItemChanges['replacements'] = {};
    for (const r of removed) {
      const to = targets[`${r.field.key}/${r.slug}`];
      replacements[r.field.key] = {
        ...replacements[r.field.key],
        [r.slug]: to === NONE ? null : to,
      };
    }
    const filled = Object.fromEntries(
      required.flatMap((f) => {
        // an untouched checkbox shows as unticked: send that false
        const v = defaults[f.key] ?? (f.field_type === 'checkbox' ? false : undefined);
        const value = f.field_type === 'number' && typeof v === 'string' ? Number(v) : v;
        return v === undefined || v === '' ? [] : [[f.key, value]];
      }),
    );
    onConfirm({ replacements, defaults: filled });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent closeLabel={t('close')}>
        <DialogHeader>
          <DialogTitle>{t('admin.changesTitle')}</DialogTitle>
          <DialogDescription>{t('admin.changesText')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {unsaved && <p className="text-sm text-destructive">{t('admin.saveOptionsFirst')}</p>}
          {removed.map((r) => {
            const id = `${r.field.key}/${r.slug}`;
            return (
              <div key={id} className="flex flex-col gap-2">
                <Label>
                  {t('admin.replaceOption', {
                    option: localized(r.label, lng),
                    field: localized(r.field.label, lng),
                  })}
                </Label>
                <Select
                  value={targets[id]}
                  onValueChange={(v) => setTargets((s) => ({ ...s, [id]: v }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {kept(r.field, r.slug).map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {localized(o.label, lng)}
                      </SelectItem>
                    ))}
                    {!r.field.required && (
                      <SelectItem value={NONE}>{t('admin.clearValue')}</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
            );
          })}
          {required.map((f) => {
            const value = defaults[f.key];
            const set = (v: unknown) => setDefaults((s) => ({ ...s, [f.key]: v }));
            return (
              <div key={f.key} className="flex flex-col gap-2">
                <Label>{t('admin.defaultFor', { field: localized(f.label, lng) })}</Label>
                {f.field_type === 'select' || f.field_type === 'enum' ? (
                  <Select value={(value as string | undefined) ?? ''} onValueChange={set}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {f.options.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {localized(o.label, lng)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : f.field_type === 'checkbox' ? (
                  <Checkbox checked={value === true} onCheckedChange={(c) => set(c === true)} />
                ) : (
                  <Input
                    type={f.field_type === 'number' ? 'number' : 'text'}
                    value={(value as string | undefined) ?? ''}
                    onChange={(e) => set(e.target.value)}
                  />
                )}
                <p className="text-xs text-muted-foreground">{t('admin.defaultHint')}</p>
              </div>
            );
          })}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>
            {t('cancel')}
          </Button>
          <Button onClick={confirm}>{t('admin.confirmSave')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
