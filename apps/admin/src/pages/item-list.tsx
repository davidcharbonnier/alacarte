import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { GenericItemTable } from '../components/shared/generic-item-table';
import { errorMessage } from '../lib/api/client';
import { useSchema } from '../lib/context/schema-context';
import { getAccentColor, resolveIcon } from '../lib/icons/icon-registry';

export function ItemListPage({ itemType }: { itemType: string }) {
  const { schema, isLoading, error } = useSchema(itemType);

  if (isLoading) return <p className="text-muted-foreground">Loading schema…</p>;
  if (error)
    return (
      <Alert variant="destructive">
        <AlertDescription>Failed to load schema: {errorMessage(error)}</AlertDescription>
      </Alert>
    );
  if (!schema)
    return (
      <Alert variant="warning">
        <AlertDescription>Schema not found for type: {itemType}</AlertDescription>
      </Alert>
    );

  const accent = getAccentColor(schema.color);
  const Icon = resolveIcon(schema.icon);

  return (
    <div className="flex flex-col gap-8 pb-24">
      <div className="flex items-center gap-4">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-secondary">
          <Icon className="size-6" style={{ color: accent }} />
        </div>
        <div>
          <h1 className="text-2xl">{schema.plural_name}</h1>
          <p className="text-sm text-muted-foreground">
            Manage {schema.plural_name.toLowerCase()} items and bulk import data
          </p>
        </div>
      </div>

      <div className="flex justify-end">
        <Button variant="outline" asChild>
          <Link to="/items/$itemType/seed" params={{ itemType }}>
            <Plus />
            Seed data
          </Link>
        </Button>
      </div>

      <Card>
        <CardContent className="p-6">
          <GenericItemTable itemType={itemType} />
        </CardContent>
      </Card>

      <Button asChild size="icon" className="fixed right-6 bottom-6 size-14 rounded-2xl">
        <Link to="/items/$itemType/seed" params={{ itemType }} aria-label="Add item">
          <Plus className="size-6" />
        </Link>
      </Button>
    </div>
  );
}
