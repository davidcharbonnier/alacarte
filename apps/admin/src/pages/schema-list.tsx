import type { components } from '@alacarte/api-client';
import { type LocalizedText, localized } from '@alacarte/domain';
import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { Badge } from '@alacarte/ui/components/badge';
import { Button } from '@alacarte/ui/components/button';
import { Card } from '@alacarte/ui/components/card';
import { ColorPicker } from '@alacarte/ui/components/color-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@alacarte/ui/components/dialog';
import { IconPicker } from '@alacarte/ui/components/icon-picker';
import { Input } from '@alacarte/ui/components/input';
import { Label } from '@alacarte/ui/components/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@alacarte/ui/components/table';
import { Textarea } from '@alacarte/ui/components/textarea';
import { TypeIcon } from '@alacarte/ui/components/type-icon';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { Eye, EyeOff, FileUp, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { blankText, LocalizedInput } from '../components/shared/localized-input';
import { $api, errorMessage } from '../lib/api/client';
import { useColorPickerLabels } from '../lib/color-picker-labels';
import { useIconPickerLabels } from '../lib/icon-picker-labels';

export function SchemaListPage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<components['schemas']['SchemaSummary'] | null>(
    null,
  );

  const { data, isLoading, error } = $api.useQuery('get', '/api/schemas', {
    params: { query: { include_inactive: 'true' } },
  });
  // `schemas` is null when there is none to list
  const schemas = data?.schemas ?? [];

  // Prefix of both list queries (active only, all); the detail queries have another path.
  const invalidateLists = () =>
    queryClient.invalidateQueries({ queryKey: ['get', '/api/schemas'] });

  const createMutation = $api.useMutation('post', '/admin/schemas', {
    onSuccess: () => {
      invalidateLists();
      setIsCreateOpen(false);
    },
  });

  const importMutation = $api.useMutation('post', '/admin/schemas', {
    onSuccess: ({ name }) => {
      invalidateLists();
      navigate({ to: '/schemas/$type', params: { type: name } });
    },
  });

  const deleteMutation = $api.useMutation('delete', '/admin/schemas/{type}', {
    onSuccess: () => {
      invalidateLists();
      setDeleteTarget(null);
    },
  });

  const toggleMutation = $api.useMutation('put', '/admin/schemas/{type}', {
    onSuccess: invalidateLists,
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="mb-1 text-2xl">{t('admin.schemas')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('admin.schemaCount', { count: schemas.length })}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setIsImportOpen(true)}>
            <FileUp />
            {t('admin.importSchema')}
          </Button>
          <Button onClick={() => setIsCreateOpen(true)}>
            <Plus />
            {t('admin.createSchema')}
          </Button>
        </div>
      </div>

      <Card className="overflow-hidden">
        {isLoading && (
          <p className="p-8 text-center text-muted-foreground">{t('admin.loadingSchemas')}</p>
        )}
        {error && (
          <div className="p-6">
            <Alert variant="destructive">
              <AlertDescription>{errorMessage(error)}</AlertDescription>
            </Alert>
          </div>
        )}
        {schemas.length === 0 && !isLoading ? (
          <div className="flex flex-col items-center gap-2 py-16 text-muted-foreground">
            <ShieldCheck className="size-12" />
            <p>{t('admin.noSchemas')}</p>
          </div>
        ) : (
          <Table className="table-fixed">
            <colgroup>
              <col className="w-[32%]" />
              <col className="w-[24%]" />
              <col className="w-[12%]" />
              <col className="w-[16%]" />
              <col className="w-[16%]" />
            </colgroup>
            <TableHeader className="bg-card">
              <TableRow>
                <TableHead>{t('name')}</TableHead>
                <TableHead>{t('admin.display')}</TableHead>
                <TableHead>{t('admin.fields')}</TableHead>
                <TableHead>{t('admin.status')}</TableHead>
                <TableHead className="text-right">{t('admin.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schemas.map((schema) => {
                return (
                  <TableRow key={schema.id}>
                    <TableCell className="py-3">
                      <div className="flex items-center gap-3">
                        <TypeIcon icon={schema.icon} color={schema.color} size={18} tile />
                        <span className="truncate font-medium">{schema.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="py-3">
                      <span className="block truncate text-muted-foreground">
                        {localized(schema.display_name, i18n.language)}
                      </span>
                    </TableCell>
                    <TableCell className="py-3">
                      <Badge variant="outline">{schema.fields?.length || 0}</Badge>
                    </TableCell>
                    <TableCell className="py-3">
                      <button
                        type="button"
                        aria-label={t(
                          schema.is_active ? 'admin.deactivateNamed' : 'admin.activateNamed',
                          {
                            name: schema.name,
                          },
                        )}
                        className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() =>
                          toggleMutation.mutate({
                            params: { path: { type: schema.name } },
                            body: { is_active: !schema.is_active },
                          })
                        }
                      >
                        <Badge
                          variant={schema.is_active ? 'default' : 'outline'}
                          className="gap-1 text-sm"
                        >
                          {schema.is_active ? (
                            <Eye className="size-4" />
                          ) : (
                            <EyeOff className="size-4" />
                          )}
                          {t(schema.is_active ? 'admin.active' : 'admin.inactive')}
                        </Badge>
                      </button>
                    </TableCell>
                    <TableCell className="py-3">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="size-8" asChild>
                          <Link
                            to="/schemas/$type"
                            params={{ type: schema.name }}
                            aria-label={t('admin.editNamed', { name: schema.name })}
                          >
                            <Pencil />
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 text-destructive"
                          onClick={() => setDeleteTarget(schema)}
                          aria-label={t('admin.deleteNamed', { name: schema.name })}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      <Dialog
        open={isCreateOpen}
        onOpenChange={(open) => {
          setIsCreateOpen(open);
          createMutation.reset();
        }}
      >
        <DialogContent closeLabel={t('close')}>
          <DialogHeader>
            <DialogTitle>{t('admin.createSchema')}</DialogTitle>
            <DialogDescription className="sr-only">{t('admin.createSchemaText')}</DialogDescription>
          </DialogHeader>
          <CreateSchemaForm
            onSubmit={(data) => createMutation.mutate({ body: { ...data, fields: [] } })}
            isLoading={createMutation.isPending}
            error={createMutation.error && errorMessage(createMutation.error)}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={isImportOpen}
        onOpenChange={(open) => {
          setIsImportOpen(open);
          importMutation.reset();
        }}
      >
        <DialogContent closeLabel={t('close')}>
          <DialogHeader>
            <DialogTitle>{t('admin.importSchema')}</DialogTitle>
            <DialogDescription>{t('admin.importSchemaText')}</DialogDescription>
          </DialogHeader>
          <ImportSchemaForm
            onSubmit={(body) => importMutation.mutate({ body })}
            isLoading={importMutation.isPending}
            error={importMutation.error && errorMessage(importMutation.error)}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent closeLabel={t('close')}>
          <DialogHeader>
            <DialogTitle>{t('admin.deleteSchemaTitle')}</DialogTitle>
            <DialogDescription>
              {t('admin.deleteSchemaText', {
                name: deleteTarget && localized(deleteTarget.display_name, i18n.language),
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              {t('cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() =>
                deleteTarget &&
                deleteMutation.mutate({ params: { path: { type: deleteTarget.name } } })
              }
            >
              {t('delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** The shape `POST /admin/schemas` takes: texts are `{fr, en}` maps, option and group keys optional. */
const EXAMPLE = {
  name: 'cheese',
  display_name: { fr: 'Fromage', en: 'Cheese' },
  plural_name: { fr: 'Fromages', en: 'Cheeses' },
  icon: 'wine',
  color: 'butter',
  groups: [{ key: 'info', label: { fr: 'Infos', en: 'Info' } }],
  fields: [
    {
      key: 'milk',
      label: { fr: 'Lait', en: 'Milk' },
      field_type: 'select',
      group: 'info',
      options: [{ label: { fr: 'Vache', en: 'Cow' } }],
    },
  ],
};

function ImportSchemaForm({
  onSubmit,
  isLoading,
  error,
}: {
  onSubmit: (body: components['schemas']['CreateBody']) => void;
  isLoading: boolean;
  error?: string | null;
}) {
  const { t } = useTranslation();
  const [json, setJson] = useState('');
  const [parseError, setParseError] = useState(false);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          onSubmit(JSON.parse(json));
          setParseError(false);
        } catch {
          setParseError(true);
        }
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="schema-json">{t('admin.schemaJson')}</Label>
        <Textarea
          id="schema-json"
          required
          className="min-h-48 font-mono text-xs"
          value={json}
          onChange={(e) => setJson(e.target.value)}
          aria-invalid={parseError}
        />
        <Button variant="outline" className="self-start has-focus-visible:ring-2" asChild>
          <label>
            {t('admin.chooseJson')}
            <input
              type="file"
              accept=".json"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) setJson(await file.text());
              }}
            />
          </label>
        </Button>
      </div>
      <pre className="max-h-40 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs">
        {JSON.stringify(EXAMPLE, null, 2)}
      </pre>
      {(parseError || error) && (
        <Alert variant="destructive">
          <AlertDescription>{parseError ? t('admin.invalidJson') : error}</AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        <Button type="submit" disabled={isLoading}>
          {t('admin.importSchema')}
        </Button>
      </DialogFooter>
    </form>
  );
}

function CreateSchemaForm({
  onSubmit,
  isLoading,
  error,
}: {
  onSubmit: (data: {
    name: string;
    display_name: LocalizedText;
    plural_name: LocalizedText;
    icon: string;
    color: string;
  }) => void;
  isLoading: boolean;
  error?: string | null;
}) {
  const { t } = useTranslation();
  const iconLabels = useIconPickerLabels();
  const colorPickerLabels = useColorPickerLabels();
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState(blankText);
  const [pluralName, setPluralName] = useState(blankText);
  const [icon, setIcon] = useState('utensils');
  const [color, setColor] = useState('slate');

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ name, display_name: displayName, plural_name: pluralName, icon, color });
      }}
    >
      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="schema-name">{t('name')}</Label>
          <Input
            id="schema-name"
            required
            placeholder="cheese"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">{t('admin.schemaNameHint')}</p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="schema-icon">{t('admin.icon')}</Label>
          <IconPicker
            id="schema-icon"
            value={icon}
            onValueChange={setIcon}
            color={color}
            labels={iconLabels}
          />
        </div>
      </div>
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
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        <Button type="submit" disabled={isLoading}>
          {t('create')}
        </Button>
      </DialogFooter>
    </form>
  );
}
