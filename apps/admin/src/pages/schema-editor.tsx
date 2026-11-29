import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { Badge } from '@alacarte/ui/components/badge';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { Checkbox } from '@alacarte/ui/components/checkbox';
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
import { cn } from '@alacarte/ui/lib/utils';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { schemaApi } from '../lib/api/schema-api';
import { ICON_OPTIONS, resolveIcon } from '../lib/icons/icon-registry';
import type {
  ItemTypeSchema,
  SchemaField,
  SchemaVersion,
  UpdateSchemaRequest,
} from '../lib/types/schema';

const COLOR_OPTIONS = [
  { value: '#E67E22', label: 'Orange' },
  { value: '#9B59B6', label: 'Purple' },
  { value: '#E74C3C', label: 'Red' },
  { value: '#3498DB', label: 'Blue' },
  { value: '#1ABC9C', label: 'Teal' },
  { value: '#27AE60', label: 'Green' },
  { value: '#F39C12', label: 'Yellow' },
  { value: '#2C3E50', label: 'Dark' },
  { value: '#16A085', label: 'Dark Teal' },
  { value: '#D35400', label: 'Dark Orange' },
  { value: '#7F8C8D', label: 'Gray' },
  { value: '#C0392B', label: 'Dark Red' },
  { value: '#2980B9', label: 'Dark Blue' },
  { value: '#8E44AD', label: 'Dark Purple' },
  { value: '#F1C40F', label: 'Bright Yellow' },
  { value: '#673AB7', label: 'Deep Purple' },
  { value: '#009688', label: 'Teal' },
  { value: '#795548', label: 'Brown' },
  { value: '#F44336', label: 'Red' },
  { value: '#FF5722', label: 'Deep Orange' },
  { value: '#607D8B', label: 'Blue Gray' },
  { value: '#E91E63', label: 'Pink' },
  { value: '#00BCD4', label: 'Cyan' },
];

const FIELD_TYPES = [
  { value: 'text', label: 'Text' },
  { value: 'textarea', label: 'Textarea' },
  { value: 'number', label: 'Number' },
  { value: 'select', label: 'Select' },
  { value: 'checkbox', label: 'Checkbox' },
  { value: 'enum', label: 'Enum' },
];

type EditableField = Omit<SchemaField, 'id' | 'schema_id' | 'created_at' | 'updated_at'>;

export function SchemaEditorPage({ type }: { type: string }) {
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

  const { data, isLoading, error } = useQuery({
    queryKey: ['schemas', type],
    queryFn: () => schemaApi.get(type),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: UpdateSchemaRequest) => schemaApi.update(type, payload),
    onSuccess: (response) => {
      queryClient.setQueryData(['schemas', type], {
        schema: response.schema,
        fields: response.schema.fields || [],
      });
      queryClient.invalidateQueries({ queryKey: ['schemas'], exact: true });
      queryClient.invalidateQueries({ queryKey: ['schemas', 'all'], exact: true });
      setToast({ open: true, message: response.message });
      if (response.updated) {
        setSaveCount((c) => c + 1);
      }
    },
  });

  if (isLoading) return <p className="text-muted-foreground">Loading schema…</p>;
  if (error || !data)
    return (
      <Alert variant="destructive">
        <AlertDescription>Schema not found</AlertDescription>
      </Alert>
    );

  const { schema, fields } = data;
  const SchemaIcon = resolveIcon(schema.icon);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-4">
          <Button variant="ghost" asChild>
            <Link to="/schemas">
              <ArrowLeft />
              Back
            </Link>
          </Button>
          <div className="flex items-center gap-3">
            <IconTile icon={<SchemaIcon style={{ color: schema.color }} />} color={schema.color} />
            <div>
              <h1 className="text-2xl">{schema.display_name}</h1>
              <p className="text-sm text-muted-foreground">
                Schema editor for {schema.plural_name}
              </p>
            </div>
          </div>
        </div>
        <Button
          variant="outline"
          onClick={() => updateMutation.mutate({ is_active: !schema.is_active })}
          disabled={updateMutation.isPending}
        >
          {schema.is_active ? <EyeOff /> : <Eye />}
          {schema.is_active ? 'Deactivate' : 'Activate'}
        </Button>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="fields">Fields</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
          <TabsTrigger value="versions">Version History</TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === 'fields' && (
        <SchemaBuilder
          key={`builder-${saveCount}`}
          fields={fields}
          onSave={(fieldsData) => updateMutation.mutate({ fields: fieldsData })}
          isSaving={updateMutation.isPending}
        />
      )}
      {tab === 'settings' && (
        <SchemaSettings
          key={`settings-${saveCount}`}
          schema={schema}
          fields={fields}
          onSave={(settings) => updateMutation.mutate(settings)}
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

function IconTile({
  icon,
  color,
  className,
}: {
  icon: ReactNode;
  color: string;
  className?: string;
}) {
  return (
    <div
      className={cn('flex size-10 items-center justify-center rounded-lg', className)}
      style={{ backgroundColor: `${color}20` }}
    >
      {icon}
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
            <h2 className="text-lg font-medium">Schema Fields</h2>
            <p className="text-sm text-muted-foreground">
              Define the fields that make up this item type
            </p>
          </div>
          <Button onClick={add}>
            <Plus />
            Add Field
          </Button>
        </div>

        {list.length === 0 ? (
          <div className="rounded-lg border-2 border-dashed py-12 text-center">
            <p className="mb-2 text-muted-foreground">No fields defined yet</p>
            <Button variant="outline" onClick={add}>
              <Plus />
              Add your first field
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {list.map((field, i) => (
              <Card key={i}>
                <CardContent className="p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {field.label || 'Untitled field'}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                      aria-label="Move up"
                    >
                      <ChevronUp />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      disabled={i === list.length - 1}
                      onClick={() => move(i, 1)}
                      aria-label="Move down"
                    >
                      <ChevronDown />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 text-destructive"
                      onClick={() => remove(i)}
                      aria-label="Delete field"
                    >
                      <Trash2 />
                    </Button>
                  </div>
                  <div className="flex flex-col gap-3">
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Field key">
                        <Input
                          required
                          placeholder="e.g., name"
                          value={field.key}
                          onChange={(e) => update(i, { key: e.target.value })}
                        />
                      </Field>
                      <Field label="Display label">
                        <Input
                          required
                          value={field.label}
                          onChange={(e) => update(i, { label: e.target.value })}
                        />
                      </Field>
                    </div>
                    <div className="flex items-end gap-3">
                      <Field label="Type">
                        <TypeSelect
                          className="min-w-[140px]"
                          value={field.field_type}
                          onValueChange={(v) =>
                            update(i, { field_type: v as EditableField['field_type'] })
                          }
                        >
                          {FIELD_TYPES.map((t) => (
                            <SelectItem key={t.value} value={t.value}>
                              {t.label}
                            </SelectItem>
                          ))}
                        </TypeSelect>
                      </Field>
                      <Field label="Group">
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
                        Required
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
              Save fields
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
  schema: ItemTypeSchema;
  fields: SchemaField[];
  onSave: (s: UpdateSchemaRequest) => void;
  isSaving: boolean;
}) {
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

  const PreviewIcon = resolveIcon(icon);

  return (
    <Card>
      <CardContent className="p-6">
        <h2 className="mb-4 text-lg font-medium">Schema Settings</h2>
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
            <Field label="Display Name">
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </Field>
            <Field label="Plural Name">
              <Input value={pluralName} onChange={(e) => setPluralName(e.target.value)} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Icon">
              <TypeSelect value={icon} onValueChange={setIcon}>
                {ICON_OPTIONS.map((o) => (
                  <SelectItem key={o.name} value={o.name}>
                    {o.label}
                  </SelectItem>
                ))}
              </TypeSelect>
            </Field>
            <Field label="Color">
              <TypeSelect value={color} onValueChange={setColor}>
                {COLOR_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    <span className="flex items-center gap-2">
                      <span className="size-4 rounded-sm" style={{ backgroundColor: o.value }} />
                      {o.label}
                    </span>
                  </SelectItem>
                ))}
              </TypeSelect>
            </Field>
          </div>
          <div className="flex items-center gap-3 rounded-lg bg-muted p-4">
            <IconTile
              className="size-12 rounded-xl"
              color={color}
              icon={<PreviewIcon style={{ color }} />}
            />
            <div>
              <p className="font-medium">Preview</p>
              <p className="text-sm text-muted-foreground">
                How your schema will appear in navigation
              </p>
            </div>
          </div>
          <div>
            <h3 className="text-base font-medium">Uniqueness Constraint</h3>
            <p className="mb-2 text-sm text-muted-foreground">
              Select fields that together define a unique item. Duplicates will be rejected.
            </p>
            <div className="flex flex-wrap gap-2">
              {fields.map((f) => {
                const active = uniqueFields.includes(f.key);
                return (
                  <button
                    key={f.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleUnique(f.key)}
                    className={cn(
                      'flex items-center gap-1 rounded-md border px-3 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active && 'border-primary bg-primary text-primary-foreground',
                    )}
                  >
                    <span className="font-medium">{f.label}</span>
                    <span className="text-xs opacity-70">({f.key})</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <Button type="submit" disabled={isSaving}>
              <Save />
              Save Settings
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function SchemaVersionHistory({ schemaType }: { schemaType: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['schemas', schemaType],
    queryFn: () => schemaApi.get(schemaType),
  });

  if (isLoading) return <p className="text-muted-foreground">Loading versions…</p>;
  const versions = (data?.schema.versions || []) as SchemaVersion[];

  return (
    <Card>
      <CardContent className="p-6">
        <div className="mb-6 flex items-center gap-2">
          <History className="size-5 text-muted-foreground" />
          <h2 className="text-base font-medium">Version history</h2>
        </div>
        {versions.length === 0 ? (
          <p className="text-muted-foreground">No version history available</p>
        ) : (
          <div className="flex flex-col gap-4">
            {versions.map((version, i) => {
              const prev =
                i > 0 ? (Array.isArray(versions[i - 1].fields) ? versions[i - 1].fields : []) : [];
              const cur = Array.isArray(version.fields) ? version.fields : [];
              const diff = computeDiff(prev, cur);
              const totalChanges = diff.added.length + diff.removed.length + diff.modified.length;
              return (
                <Card key={version.id} className={cn(version.is_active && 'border-primary')}>
                  <CardContent className="p-5">
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="text-base font-medium">Version {version.version}</span>
                        {version.is_active && <Badge>Active</Badge>}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {new Date(version.created_at).toLocaleString()}
                      </span>
                    </div>

                    {i === 0 ? (
                      <p className="text-xs text-muted-foreground">Initial schema definition</p>
                    ) : totalChanges === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No field changes (metadata only)
                      </p>
                    ) : (
                      <div className="mt-2 flex flex-col gap-3">
                        {diff.added.length > 0 && (
                          <DiffRow
                            icon={<CirclePlus className="size-[18px] text-primary" />}
                            label="Added"
                            fields={diff.added}
                          />
                        )}
                        {diff.removed.length > 0 && (
                          <DiffRow
                            icon={<CircleMinus className="size-[18px] text-destructive" />}
                            label="Removed"
                            fields={diff.removed}
                            className="border-destructive/50 text-destructive"
                          />
                        )}
                        {diff.modified.length > 0 && (
                          <DiffRow
                            icon={<Pencil className="size-[18px] text-muted-foreground" />}
                            label="Modified"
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
  fields: SchemaField[];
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

function computeDiff(prev: SchemaField[], cur: SchemaField[]) {
  const prevMap = new Map(prev.map((f) => [f.key, f]));
  const curMap = new Map(cur.map((f) => [f.key, f]));
  const added: SchemaField[] = [];
  const removed: SchemaField[] = [];
  const modified: SchemaField[] = [];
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
