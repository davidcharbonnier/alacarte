import type { components } from '@alacarte/api-client';
import type { SchemaField } from '@alacarte/domain';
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
} from 'lucide-react';
import { cloneElement, type ReactElement, type ReactNode, useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { $api } from '../lib/api/client';
import { i18n } from '../lib/i18n';

type SchemaDetail = components['schemas']['SchemaDetail'];
type UpdateBody = components['schemas']['UpdateBody'];
type FieldIn = components['schemas']['FieldIn'];

const FIELD_TYPES = ['text', 'textarea', 'number', 'select', 'checkbox', 'enum'];

type EditableField = SchemaField;

export function SchemaEditorPage({ type }: { type: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('fields');
  const [saveCount, setSaveCount] = useState(0);
  const [toast, setToast] = useState<{ open: boolean; message: string }>({
    open: false,
    message: '',
  });

  useEffect(() => {
    if (!toast.open) return;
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
  });

  const save = (body: UpdateBody) => updateMutation.mutate({ ...path, body });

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
              <h1 className="text-2xl">{schema.display_name}</h1>
              <p className="text-sm text-muted-foreground">
                {t('admin.schemaEditorFor', { name: schema.plural_name })}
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
        <SchemaBuilder
          key={`builder-${saveCount}`}
          fields={fields}
          onSave={(fieldsData) => save({ fields: fieldsData })}
          isSaving={updateMutation.isPending}
        />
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
          role="status"
          className="fixed bottom-6 left-1/2 z-50 w-auto max-w-md -translate-x-1/2 shadow-lg"
        >
          <AlertDescription>{toast.message}</AlertDescription>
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

function SchemaBuilder({
  fields,
  onSave,
  isSaving,
}: {
  fields: SchemaField[];
  onSave: (fields: EditableField[]) => void;
  isSaving: boolean;
}) {
  const { t } = useTranslation();
  const [list, setList] = useState<EditableField[]>(() => fields.map(toEditable));

  useEffect(() => {
    setList(fields.map(toEditable));
  }, [fields]);

  const add = () =>
    setList((l) => [
      ...l,
      {
        key: '',
        label: '',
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

  return (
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
                      {field.label || t('admin.untitledField')}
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
                    <div className="grid grid-cols-2 gap-3">
                      <Field label={t('admin.fieldKey')}>
                        <Input
                          required
                          placeholder={t('admin.fieldKeyExample')}
                          value={field.key}
                          onChange={(e) => update(i, { key: e.target.value })}
                        />
                      </Field>
                      <Field label={t('admin.displayLabel')}>
                        <Input
                          required
                          value={field.label}
                          onChange={(e) => update(i, { label: e.target.value })}
                        />
                      </Field>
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
                        <Input
                          value={field.group ?? ''}
                          onChange={(e) => update(i, { group: e.target.value })}
                        />
                      </Field>
                      <Label className="flex h-10 items-center gap-2">
                        <Checkbox
                          checked={field.required}
                          onCheckedChange={(c) => update(i, { required: c === true })}
                        />
                        {t('admin.required')}
                      </Label>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
            <Button
              className="self-end"
              onClick={() => onSave(list.map((f, idx) => ({ ...f, order: idx })))}
              disabled={isSaving}
            >
              <Save />
              {t('admin.saveFields')}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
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
  const { t } = useTranslation();
  const [displayName, setDisplayName] = useState(schema.display_name);
  const [pluralName, setPluralName] = useState(schema.plural_name);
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
            <Field label={t('displayName')}>
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </Field>
            <Field label={t('admin.pluralName')}>
              <Input value={pluralName} onChange={(e) => setPluralName(e.target.value)} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label={t('admin.icon')}>
              <IconPicker value={icon} onValueChange={setIcon} color={color} />
            </Field>
            <div className="flex flex-col gap-2">
              <Label id="schema-color">{t('admin.colour')}</Label>
              <ColorPicker
                aria-labelledby="schema-color"
                value={color}
                onValueChange={setColor}
                icon={icon}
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
                    {f.label}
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
  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {icon}
        {label} ({fields.length})
      </div>
      <div className="flex flex-wrap gap-1.5">
        {fields.map((f) => (
          <Badge key={f.key} variant="outline" className={className}>
            {f.label || f.key}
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
      if (p.field_type !== c.field_type || p.required !== c.required || p.label !== c.label) {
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
