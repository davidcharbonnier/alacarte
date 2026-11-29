import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { Badge } from '@alacarte/ui/components/badge';
import { Button } from '@alacarte/ui/components/button';
import { Card } from '@alacarte/ui/components/card';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@alacarte/ui/components/table';
import { cn } from '@alacarte/ui/lib/utils';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Eye, EyeOff, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { schemaApi } from '../lib/api/schema-api';
import { ICON_OPTIONS, resolveIcon } from '../lib/icons/icon-registry';
import type { ItemTypeSchema } from '../lib/types/schema';

const COLOR_OPTIONS = [
  '#E67E22',
  '#9B59B6',
  '#E74C3C',
  '#3498DB',
  '#1ABC9C',
  '#27AE60',
  '#F39C12',
  '#2C3E50',
  '#16A085',
  '#D35400',
  '#7F8C8D',
  '#C0392B',
  '#2980B9',
  '#8E44AD',
  '#673AB7',
  '#009688',
  '#795548',
  '#F44336',
  '#FF5722',
  '#607D8B',
  '#E91E63',
  '#00BCD4',
  '#FFEB3B',
  '#9C27B0',
];

export function SchemaListPage() {
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ItemTypeSchema | null>(null);

  const {
    data: schemas = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ['schemas', 'all'],
    queryFn: async () => {
      try {
        return (await schemaApi.list(true)) ?? [];
      } catch {
        return [];
      }
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: {
      name: string;
      display_name: string;
      plural_name: string;
      icon: string;
      color: string;
    }) => schemaApi.create({ ...data, is_active: true, fields: [] }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['schemas'], exact: true });
      queryClient.invalidateQueries({ queryKey: ['schemas', 'all'], exact: true });
      setIsCreateOpen(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (type: string) => schemaApi.delete(type),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['schemas'], exact: true });
      queryClient.invalidateQueries({ queryKey: ['schemas', 'all'], exact: true });
      setDeleteTarget(null);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ type, isActive }: { type: string; isActive: boolean }) =>
      schemaApi.update(type, { is_active: isActive }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['schemas'], exact: true });
      queryClient.invalidateQueries({ queryKey: ['schemas', 'all'], exact: true });
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="mb-1 text-2xl">Schemas</h1>
          <p className="text-sm text-muted-foreground">
            {schemas.length} schema{schemas.length !== 1 ? 's' : ''} defined
          </p>
        </div>
        <Button onClick={() => setIsCreateOpen(true)}>
          <Plus />
          Create schema
        </Button>
      </div>

      <Card className="overflow-hidden">
        {isLoading && <p className="p-8 text-center text-muted-foreground">Loading schemas…</p>}
        {error && (
          <div className="p-6">
            <Alert variant="destructive">
              <AlertDescription>{(error as Error).message}</AlertDescription>
            </Alert>
          </div>
        )}
        {schemas.length === 0 && !isLoading ? (
          <div className="flex flex-col items-center gap-2 py-16 text-muted-foreground">
            <ShieldCheck className="size-12" />
            <p>No schemas found</p>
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
                <TableHead>Name</TableHead>
                <TableHead>Display</TableHead>
                <TableHead>Fields</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schemas.map((schema) => {
                const Icon = resolveIcon(schema.icon);
                return (
                  <TableRow key={schema.id}>
                    <TableCell className="py-3">
                      <div className="flex items-center gap-3">
                        <div
                          className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-muted"
                          style={{ color: schema.color }}
                        >
                          <Icon className="size-[18px]" />
                        </div>
                        <span className="truncate font-medium">{schema.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="py-3">
                      <span className="block truncate text-muted-foreground">
                        {schema.display_name}
                      </span>
                    </TableCell>
                    <TableCell className="py-3">
                      <Badge variant="outline">{schema.fields?.length || 0}</Badge>
                    </TableCell>
                    <TableCell className="py-3">
                      <button
                        type="button"
                        aria-label={`${schema.is_active ? 'Deactivate' : 'Activate'} ${schema.name}`}
                        className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() =>
                          toggleMutation.mutate({ type: schema.name, isActive: !schema.is_active })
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
                          {schema.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </button>
                    </TableCell>
                    <TableCell className="py-3">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="size-8" asChild>
                          <Link
                            to="/schemas/$type"
                            params={{ type: schema.name }}
                            aria-label={`Edit ${schema.name}`}
                          >
                            <Pencil />
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 text-destructive"
                          onClick={() => setDeleteTarget(schema)}
                          aria-label={`Delete ${schema.name}`}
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

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create schema</DialogTitle>
            <DialogDescription className="sr-only">Define a new item type</DialogDescription>
          </DialogHeader>
          <CreateSchemaForm
            onSubmit={(data) => createMutation.mutate(data)}
            isLoading={createMutation.isPending}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete schema?</DialogTitle>
            <DialogDescription>
              Delete &quot;{deleteTarget?.display_name}&quot; and all its items? This cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.name)}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CreateSchemaForm({
  onSubmit,
  isLoading,
}: {
  onSubmit: (data: {
    name: string;
    display_name: string;
    plural_name: string;
    icon: string;
    color: string;
  }) => void;
  isLoading: boolean;
}) {
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [pluralName, setPluralName] = useState('');
  const [icon, setIcon] = useState(ICON_OPTIONS[0].name);
  const [color, setColor] = useState(COLOR_OPTIONS[0]);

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
          <Label htmlFor="schema-name">Name</Label>
          <Input
            id="schema-name"
            required
            placeholder="cheese"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">lowercase-kebab, unique</p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="schema-icon">Icon</Label>
          <Select value={icon} onValueChange={setIcon}>
            <SelectTrigger id="schema-icon">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ICON_OPTIONS.map((opt) => (
                <SelectItem key={opt.name} value={opt.name}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="schema-display-name">Display name</Label>
          <Input
            id="schema-display-name"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="schema-plural-name">Plural name</Label>
          <Input
            id="schema-plural-name"
            required
            value={pluralName}
            onChange={(e) => setPluralName(e.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label>Color</Label>
        <div className="flex flex-wrap gap-2">
          {COLOR_OPTIONS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={c}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              style={{ backgroundColor: c }}
              className={cn(
                'size-9 rounded-xl border-2 border-transparent transition-transform outline-none hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring',
                color === c && 'border-foreground',
              )}
            />
          ))}
        </div>
      </div>
      <DialogFooter>
        <Button type="submit" disabled={isLoading}>
          Create
        </Button>
      </DialogFooter>
    </form>
  );
}
