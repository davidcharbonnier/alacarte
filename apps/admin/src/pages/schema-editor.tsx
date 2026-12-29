import type { components } from '@alacarte/api-client';
import { type LocalizedText, localized, type SchemaField } from '@alacarte/domain';
import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { Badge } from '@alacarte/ui/components/badge';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { Checkbox } from '@alacarte/ui/components/checkbox';
import { Chip } from '@alacarte/ui/components/chip';
import { ColorPicker } from '@alacarte/ui/components/color-picker';
import { IconPicker } from '@alacarte/ui/components/icon-picker';
import { Input } from '@alacarte/ui/components/input';
import { Label } from '@alacarte/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@alacarte/ui/components/select';
import { Tabs, TabsList, TabsTrigger } from '@alacarte/ui/components/tabs';
import { TypeIcon } from '@alacarte/ui/components/type-icon';
import { cn } from '@alacarte/ui/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  CircleMinus,
  CirclePlus,
  Eye,
  EyeOff,
  History,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { cloneElement, type ReactElement, type ReactNode, useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { blankText, LocalizedInput } from '../components/shared/localized-input';
import {
  type ItemChanges,
  type RemovedOption,
  SchemaChangesDialog,
} from '../components/shared/schema-changes-dialog';
import { $api, errorMessage } from '../lib/api/client';
import { useColorPickerLabels } from '../lib/color-picker-labels';
import { i18n } from '../lib/i18n';
import { useIconPickerLabels } from '../lib/icon-picker-labels';

type SchemaDetail = components['schemas']['SchemaDetail'];
type UpdateBody = components['schemas']['UpdateBody'];
type FieldIn = components['schemas']['FieldIn'];
type GroupOut = components['schemas']['GroupOut'];

const FIELD_TYPES = ['text', 'textarea', 'number', 'select', 'checkbox', 'enum'];

/**
 * A new option has no `value` yet: the API derives its slug from the English label. `was` is the
 * saved slug of an option whose slug the admin edited: the update renames it and rewrites items.
 */
type EditableOption = { value?: string; was?: string; label: LocalizedText };
type EditableField = Omit<SchemaField, 'options'> & { options: EditableOption[] };
/** A new group has no `key` yet; fields point at it by `temp`, which the API swaps for its key. */
type EditableGroup = { key?: string; temp?: string; label: LocalizedText };
const groupRef = (g: EditableGroup) => g.key ?? g.temp ?? '';

export function SchemaEditorPage({ type }: { type: string }) {
  const { t, i18n: lang } = useTranslation();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('fields');
  const [saveCount, setSaveCount] = useState(0);
  // An error stays until closed: it can name the items that would become duplicates.
  const [toast, setToast] = useState<{ open: boolean; message: string; error?: boolean }>({
    open: false,
    message: '',
  });

  useEffect(() => {
    if (!toast.open || toast.error) return;
    const id = setTimeout(() => setToast((t) => ({ ...t, open: false })), 3000);
    return () => clearTimeout(id);
  }, [toast]);

  const path = { params: { path: { type } } };
  const { data: schema, isLoading, error } = $api.useQuery('get', '/api/schemas/{type}', path);

  const updateMutation = $api.useMutation('put', '/admin/schemas/{type}', {
    onSuccess: (response) => {
      queryClient.setQueryData(
        $api.queryOptions('get', '/api/schemas/{type}', path).queryKey,
        response.schema,
      );
      // Prefix of both list queries (active only, all); the detail queries have another path.
      queryClient.invalidateQueries({ queryKey: ['get', '/api/schemas'] });
      setToast({ open: true, message: response.message });
      if (response.updated) {
        setSaveCount((c) => c + 1);
      }
    },
    onError: (e) => setToast({ open: true, message: errorMessage(e), error: true }),
  });

  const save = (body: UpdateBody) => {
    setToast((t) => ({ ...t, open: false }));
    updateMutation.mutate({ ...path, body });
  };

  if (isLoading) return <p className="text-muted-foreground">{t('admin.loadingSchema')}</p>;
  if (error || !schema)
    return (
      <Alert variant="destructive">
        <AlertDescription>{t('admin.schemaNotFound')}</AlertDescription>
      </Alert>
    );

  const { fields } = schema;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-4">
          <Button variant="ghost" asChild>
            <Link to="/schemas">
              <ArrowLeft />
              {t('back')}
            </Link>
          </Button>
          <div className="flex items-center gap-3">
            <TypeIcon icon={schema.icon} color={schema.color} tile />
            <div>
              <h1 className="text-2xl">{localized(schema.display_name, lang.language)}</h1>
              <p className="text-sm text-muted-foreground">
                {t('admin.schemaEditorFor', { name: localized(schema.plural_name, lang.language) })}
              </p>
            </div>
          </div>
        </div>
        <Button
          variant="outline"
          onClick={() => save({ is_active: !schema.is_active })}
          disabled={updateMutation.isPending}
        >
          {schema.is_active ? <EyeOff /> : <Eye />}
          {t(schema.is_active ? 'admin.deactivate' : 'admin.activate')}
        </Button>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="fields">{t('admin.fields')}</TabsTrigger>
          <TabsTrigger value="settings">{t('settings')}</TabsTrigger>
          <TabsTrigger value="versions">{t('admin.versionHistory')}</TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === 'fields' && (
        <div className="flex flex-col gap-6">
          <SchemaBuilder
            key={`builder-${saveCount}`}
            fields={fields}
            groups={schema.groups}
            onSave={(body) => save(body)}
            isSaving={updateMutation.isPending}
          />
        </div>
      )}
      {tab === 'settings' && (
        <SchemaSettings
          key={`settings-${saveCount}`}
          schema={schema}
          fields={fields}
          onSave={save}
          isSaving={updateMutation.isPending}
        />
      )}
      {tab === 'versions' && <SchemaVersionHistory schemaType={type} />}

      {toast.open && (
        <Alert
          role={toast.error ? 'alert' : 'status'}
          className="fixed bottom-6 left-1/2 z-50 flex max-h-[50vh] w-max max-w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 items-start gap-2 overflow-y-auto shadow-lg"
        >
          <AlertDescription className="min-w-0 break-words">{toast.message}</AlertDescription>
          {toast.error && (
            <Button
              variant="ghost"
              size="icon"
              className="size-8 shrink-0"
              onClick={() => setToast((t) => ({ ...t, open: false }))}
              aria-label={t('close')}
            >
              <X />
            </Button>
          )}
        </Alert>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {cloneElement(children, { id })}
    </div>
  );
}

function TypeSelect({
  id,
  value,
  onValueChange,
  children,
  className,
}: {
  id?: string;
  value: string;
  onValueChange: (v: string) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger id={id} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>{children}</SelectContent>
    </Select>
  );
}

const NO_GROUP = '__none__';
const hasOptions = (f: EditableField) => f.field_type === 'select' || f.field_type === 'enum';
type OptionOut = SchemaField['options'][number];
/** The field as the changes dialog needs it: saved options only (a new one has no slug yet). */
const saved = (f: EditableField): SchemaField => ({
  ...f,
  options: f.options.filter((o): o is OptionOut => !!o.value),
});

function SchemaGroups({
  list,
  onChange,
}: {
  list: EditableGroup[];
  onChange: (list: EditableGroup[]) => void;
}) {
  const { t } = useTranslation();
  const update = (i: number, label: LocalizedText) =>
    onChange(list.map((g, idx) => (idx === i ? { ...g, label } : g)));

  return (
    <Card>
      <CardContent className="p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium">{t('admin.groups')}</h2>
            <p className="text-sm text-muted-foreground">{t('admin.groupsText')}</p>
          </div>
          <Button
            variant="outline"
            onClick={() => onChange([...list, { temp: crypto.randomUUID(), label: blankText() }])}
          >
            <Plus />
            {t('admin.addGroup')}
          </Button>
        </div>
        <div className="flex flex-col gap-3">
          {list.map((g, i) => (
            <div key={groupRef(g)} className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <LocalizedInput
                  required
                  label={g.key ?? t('admin.group')}
                  value={g.label}
                  onChange={(label) => update(i, label)}
                />
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 text-destructive"
                onClick={() => onChange(list.filter((_, idx) => idx !== i))}
                aria-label={t('admin.deleteGroup')}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function SchemaBuilder({
  fields,
  groups,
  onSave,
  isSaving,
}: {
  fields: SchemaField[];
  groups: GroupOut[];
  onSave: (body: UpdateBody) => void;
  isSaving: boolean;
}) {
  const { t, i18n: lang } = useTranslation();
  const [list, setList] = useState<EditableField[]>(() => fields.map(toEditable));
  const [groupList, setGroupList] = useState<EditableGroup[]>(groups);
  const [pending, setPending] = useState<{
    removed: RemovedOption[];
    required: SchemaField[];
    unsaved: boolean;
  }>();

  useEffect(() => {
    setList(fields.map(toEditable));
    setGroupList(groups);
  }, [fields, groups]);

  // A deleted new group cannot stay on a field: the API only knows it by its temp key.
  const setGroups = (next: EditableGroup[]) => {
    const gone = groupList.filter((g) => g.temp && !next.some((n) => n.temp === g.temp));
    setGroupList(next);
    if (gone.length)
      setList((l) =>
        l.map((f) => (gone.some((g) => g.temp === f.group) ? { ...f, group: '' } : f)),
      );
  };

  const add = () =>
    setList((l) => [
      ...l,
      {
        key: '',
        label: blankText(),
        field_type: 'text',
        required: false,
        order: l.length,
        options: [],
        validation: [],
        display: {},
      },
    ]);
  const remove = (i: number) => setList((l) => l.filter((_, idx) => idx !== i));
  const move = (i: number, dir: -1 | 1) => {
    setList((l) => {
      const next = [...l];
      const j = i + dir;
      if (j < 0 || j >= next.length) return l;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };
  const update = (i: number, patch: Partial<EditableField>) =>
    setList((l) => l.map((f, idx) => (idx === i ? { ...f, ...patch } : f)));

  const body = (changes?: ItemChanges): UpdateBody => ({
    fields: list.map((f, idx) => ({
      ...f,
      order: idx,
      options: f.options.map(({ value, label }) => ({ value, label })),
    })),
    groups: groupList.map((g) => ({ key: g.key, temp_key: g.temp, label: g.label })),
    renames: Object.fromEntries(
      list
        .map((f) => [f.key, f.options.filter((o) => o.was && o.value !== o.was)] as const)
        .filter(([, moved]) => moved.length)
        .map(([key, moved]) => [key, Object.fromEntries(moved.map((o) => [o.was, o.value]))]),
    ),
    ...changes,
  });
  // Removed options and fields made required rewrite items: the dialog asks how, then saves.
  const submit = () => {
    const removed = fields.flatMap((orig) => {
      const cur = list.find((f) => f.key === orig.key);
      const kept = new Set(cur?.options.map((o) => o.was ?? o.value));
      return cur
        ? orig.options
            .filter((o) => !kept.has(o.value))
            .map((o) => ({ field: saved(cur), slug: o.value, label: o.label }))
        : [];
    });
    const required = list
      .filter((f) => f.required && !fields.find((o) => o.key === f.key)?.required)
      .map(saved);
    if (removed.length + required.length === 0) return onSave(body());
    // New options have no slug yet, so the dialog cannot offer them: say so.
    const touched = new Set([...removed.map((r) => r.field.key), ...required.map((f) => f.key)]);
    const unsaved = list.some((f) => touched.has(f.key) && f.options.some((o) => !o.value));
    setPending({ removed, required, unsaved });
  };

  return (
    <div className="flex flex-col gap-6">
      <SchemaGroups list={groupList} onChange={setGroups} />
      <Card>
        <CardContent className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-medium">{t('admin.schemaFields')}</h2>
              <p className="text-sm text-muted-foreground">{t('admin.schemaFieldsText')}</p>
            </div>
            <Button onClick={add}>
              <Plus />
              {t('admin.addField')}
            </Button>
          </div>

          {list.length === 0 ? (
            <div className="rounded-lg border-2 border-dashed py-12 text-center">
              <p className="mb-2 text-muted-foreground">{t('admin.noFields')}</p>
              <Button variant="outline" onClick={add}>
                <Plus />
                {t('admin.addFirstField')}
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {list.map((field, i) => (
                <Card key={i}>
                  <CardContent className="p-4">
                    <div className="mb-2 flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {localized(field.label, lang.language) || t('admin.untitledField')}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        disabled={i === 0}
                        onClick={() => move(i, -1)}
                        aria-label={t('admin.moveUp')}
                      >
                        <ChevronUp />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        disabled={i === list.length - 1}
                        onClick={() => move(i, 1)}
                        aria-label={t('admin.moveDown')}
                      >
                        <ChevronDown />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-destructive"
                        onClick={() => remove(i)}
                        aria-label={t('admin.deleteField')}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                    <div className="flex flex-col gap-3">
                      <div className="grid gap-3 md:grid-cols-[1fr_2fr]">
                        <Field label={t('admin.fieldKey')}>
                          <Input
                            required
                            placeholder={t('admin.fieldKeyExample')}
                            value={field.key}
                            onChange={(e) => update(i, { key: e.target.value })}
                          />
                        </Field>
                        <LocalizedInput
                          required
                          label={t('admin.displayLabel')}
                          value={field.label}
                          onChange={(label) => update(i, { label })}
                        />
                      </div>
                      <div className="flex items-end gap-3">
                        <Field label={t('type')}>
                          <TypeSelect
                            className="min-w-[140px]"
                            value={field.field_type}
                            onValueChange={(v) =>
                              update(i, { field_type: v as EditableField['field_type'] })
                            }
                          >
                            {FIELD_TYPES.map((type) => (
                              <SelectItem key={type} value={type}>
                                {t(`admin.fieldType.${type}`)}
                              </SelectItem>
                            ))}
                          </TypeSelect>
                        </Field>
                        <Field label={t('admin.group')}>
                          <TypeSelect
                            className="min-w-[140px]"
                            value={field.group || NO_GROUP}
                            onValueChange={(v) => update(i, { group: v === NO_GROUP ? '' : v })}
                          >
                            <SelectItem value={NO_GROUP}>{t('admin.noGroup')}</SelectItem>
                            {groupList.map((g) => (
                              <SelectItem key={groupRef(g)} value={groupRef(g)}>
                                {localized(g.label, lang.language) || t('admin.group')}
                              </SelectItem>
                            ))}
                          </TypeSelect>
                        </Field>
                        <Label className="flex h-10 items-center gap-2">
                          <Checkbox
                            checked={field.required}
                            onCheckedChange={(c) => update(i, { required: c === true })}
                          />
                          {t('admin.required')}
                        </Label>
                      </div>
                      {hasOptions(field) && (
                        <div className="flex flex-col gap-3">
                          <h3 className="text-sm font-medium">{t('admin.options')}</h3>
                          {field.options.map((o, j) => (
                            <div
                              key={o.was ?? o.value ?? `new-${j}`}
                              className="flex items-end gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <LocalizedInput
                                  required
                                  label={o.was ?? o.value ?? t('admin.options')}
                                  value={o.label}
                                  onChange={(label) =>
                                    update(i, {
                                      options: field.options.map((x, k) =>
                                        k === j ? { ...x, label } : x,
                                      ),
                                    })
                                  }
                                />
                              </div>
                              {o.value !== undefined && (
                                <Input
                                  className="w-36 font-mono text-xs"
                                  aria-label={t('admin.optionSlug')}
                                  value={o.value}
                                  onChange={(e) =>
                                    update(i, {
                                      options: field.options.map((x, k) =>
                                        k === j
                                          ? { ...x, value: e.target.value, was: x.was ?? x.value }
                                          : x,
                                      ),
                                    })
                                  }
                                />
                              )}
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8 text-destructive"
                                onClick={() =>
                                  update(i, { options: field.options.filter((_, k) => k !== j) })
                                }
                                aria-label={t('admin.deleteOption')}
                              >
                                <Trash2 />
                              </Button>
                            </div>
                          ))}
                          <Button
                            variant="outline"
                            size="sm"
                            className="self-start"
                            onClick={() =>
                              update(i, { options: [...field.options, { label: blankText() }] })
                            }
                          >
                            <Plus />
                            {t('admin.addOption')}
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
          <div className="mt-4 flex justify-end">
            <Button onClick={submit} disabled={isSaving}>
              <Save />
              {t('admin.saveFields')}
            </Button>
          </div>
        </CardContent>
        {pending && (
          <SchemaChangesDialog
            {...pending}
            onCancel={() => setPending(undefined)}
            onConfirm={(changes) => {
              setPending(undefined);
              onSave(body(changes));
            }}
          />
        )}
      </Card>
    </div>
  );
}

function SchemaSettings({
  schema,
  fields,
  onSave,
  isSaving,
}: {
  schema: SchemaDetail;
  fields: SchemaField[];
  onSave: (s: UpdateBody) => void;
  isSaving: boolean;
}) {
  const { t, i18n: lang } = useTranslation();
  const iconLabels = useIconPickerLabels();
  const colorPickerLabels = useColorPickerLabels();
  const [displayName, setDisplayName] = useState<LocalizedText>(schema.display_name);
  const [pluralName, setPluralName] = useState<LocalizedText>(schema.plural_name);
  const [icon, setIcon] = useState(schema.icon);
  const [color, setColor] = useState(schema.color);
  const [uniqueFields, setUniqueFields] = useState<string[]>(schema.unique_fields || []);

  useEffect(() => {
    setDisplayName(schema.display_name);
    setPluralName(schema.plural_name);
    setIcon(schema.icon);
    setColor(schema.color);
    setUniqueFields(schema.unique_fields || []);
  }, [schema]);

  const toggleUnique = (k: string) =>
    setUniqueFields((u) => (u.includes(k) ? u.filter((x) => x !== k) : [...u, k]));

  return (
    <Card>
      <CardContent className="p-6">
        <h2 className="mb-4 text-lg font-medium">{t('admin.schemaSettings')}</h2>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            onSave({
              display_name: displayName,
              plural_name: pluralName,
              icon,
              color,
              unique_fields: uniqueFields,
            });
          }}
        >
          <div className="grid grid-cols-2 gap-4">
            <LocalizedInput
              required
              label={t('displayName')}
              value={displayName}
              onChange={setDisplayName}
            />
            <LocalizedInput
              required
              label={t('admin.pluralName')}
              value={pluralName}
              onChange={setPluralName}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label={t('admin.icon')}>
              <IconPicker value={icon} onValueChange={setIcon} color={color} labels={iconLabels} />
            </Field>
            <div className="flex flex-col gap-2">
              <Label id="schema-color">{t('admin.colour')}</Label>
              <ColorPicker
                aria-labelledby="schema-color"
                value={color}
                onValueChange={setColor}
                icon={icon}
                labels={colorPickerLabels}
              />
            </div>
          </div>
          <div>
            <h3 className="text-base font-medium">{t('admin.uniqueness')}</h3>
            <p className="mb-2 text-sm text-muted-foreground">{t('admin.uniquenessText')}</p>
            <div className="flex flex-wrap gap-2">
              {fields.map((f) => {
                const active = uniqueFields.includes(f.key);
                return (
                  <Chip key={f.key} pressed={active} onClick={() => toggleUnique(f.key)}>
                    {localized(f.label, lang.language)}
                    <span className="text-xs opacity-70">({f.key})</span>
                  </Chip>
                );
              })}
            </div>
          </div>
          <div>
            <Button type="submit" disabled={isSaving}>
              <Save />
              {t('admin.saveSettings')}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function SchemaVersionHistory({ schemaType }: { schemaType: string }) {
  const { t } = useTranslation();
  const { data, isLoading } = $api.useQuery('get', '/api/schemas/{type}', {
    params: { path: { type: schemaType } },
  });

  if (isLoading) return <p className="text-muted-foreground">{t('admin.loadingVersions')}</p>;
  const versions = data?.versions || [];

  return (
    <Card>
      <CardContent className="p-6">
        <div className="mb-6 flex items-center gap-2">
          <History className="size-5 text-muted-foreground" />
          <h2 className="text-base font-medium">{t('admin.versionHistory')}</h2>
        </div>
        {versions.length === 0 ? (
          <p className="text-muted-foreground">{t('admin.noVersions')}</p>
        ) : (
          <div className="flex flex-col gap-4">
            {versions.map((version, i) => {
              const diff = computeDiff(i > 0 ? fieldsOf(versions[i - 1]) : [], fieldsOf(version));
              const totalChanges = diff.added.length + diff.removed.length + diff.modified.length;
              return (
                <Card key={version.id} className={cn(version.is_active && 'border-primary')}>
                  <CardContent className="p-5">
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="text-base font-medium">
                          {t('admin.version', { version: version.version })}
                        </span>
                        {version.is_active && <Badge>{t('admin.active')}</Badge>}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {new Date(version.created_at).toLocaleString(i18n.language)}
                      </span>
                    </div>

                    {i === 0 ? (
                      <p className="text-xs text-muted-foreground">{t('admin.initialSchema')}</p>
                    ) : totalChanges === 0 ? (
                      <p className="text-xs text-muted-foreground">{t('admin.metadataOnly')}</p>
                    ) : (
                      <div className="mt-2 flex flex-col gap-3">
                        {diff.added.length > 0 && (
                          <DiffRow
                            icon={<CirclePlus className="size-[18px] text-primary" />}
                            label={t('admin.diffAdded')}
                            fields={diff.added}
                          />
                        )}
                        {diff.removed.length > 0 && (
                          <DiffRow
                            icon={<CircleMinus className="size-[18px] text-destructive" />}
                            label={t('admin.diffRemoved')}
                            fields={diff.removed}
                            className="border-destructive/50 text-destructive"
                          />
                        )}
                        {diff.modified.length > 0 && (
                          <DiffRow
                            icon={<Pencil className="size-[18px] text-muted-foreground" />}
                            label={t('admin.diffModified')}
                            fields={diff.modified}
                          />
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function DiffRow({
  icon,
  label,
  fields,
  className,
}: {
  icon: ReactNode;
  label: string;
  fields: FieldIn[];
  className?: string;
}) {
  const { language } = useTranslation().i18n;
  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {icon}
        {label} ({fields.length})
      </div>
      <div className="flex flex-wrap gap-1.5">
        {fields.map((f) => (
          <Badge key={f.key} variant="outline" className={className}>
            {f.label ? localized(f.label, language) : f.key}
          </Badge>
        ))}
      </div>
    </div>
  );
}

const fieldsOf = (v: { fields?: FieldIn[] | null }) => (Array.isArray(v.fields) ? v.fields : []);

function computeDiff(prev: FieldIn[], cur: FieldIn[]) {
  const prevMap = new Map(prev.map((f) => [f.key, f]));
  const curMap = new Map(cur.map((f) => [f.key, f]));
  const added: FieldIn[] = [];
  const removed: FieldIn[] = [];
  const modified: FieldIn[] = [];
  for (const [k, c] of curMap) {
    if (!prevMap.has(k)) added.push(c);
    else {
      const p = prevMap.get(k)!;
      if (
        p.field_type !== c.field_type ||
        p.required !== c.required ||
        p.group !== c.group ||
        JSON.stringify(p.label) !== JSON.stringify(c.label) ||
        JSON.stringify(p.options) !== JSON.stringify(c.options)
      ) {
        modified.push(c);
      }
    }
  }
  for (const [k, p] of prevMap) {
    if (!curMap.has(k)) removed.push(p);
  }
  return { added, removed, modified };
}

function toEditable(f: SchemaField): EditableField {
  return {
    key: f.key,
    label: f.label,
    field_type: f.field_type,
    required: f.required,
    order: f.order,
    group: f.group,
    options: f.options,
    validation: f.validation,
    display: f.display,
  };
}
