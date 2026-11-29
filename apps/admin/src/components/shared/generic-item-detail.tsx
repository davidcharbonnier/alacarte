import { Badge } from '@alacarte/ui/components/badge';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@alacarte/ui/components/dialog';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, CircleCheck, CircleX, Maximize2, Package, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useSchema } from '../../lib/context/schema-context';
import { getAccentColor, resolveIcon } from '../../lib/icons/icon-registry';
import type { SchemaField } from '../../lib/types/schema';

function getFieldValue(item: any, fieldKey: string): any {
  return item.field_values?.[fieldKey];
}

function formatFieldValue(field: SchemaField, value: any) {
  if (value === null || value === undefined || value === '') {
    if (field.field_type === 'checkbox') return 'No';
    return 'Not specified';
  }
  if (field.field_type === 'checkbox') return value ? 'Yes' : 'No';
  if (field.field_type === 'select' || field.field_type === 'enum') {
    const option = field.options?.find((o) => o.value === value);
    return option?.label || value;
  }
  return value.toString();
}

export function GenericItemDetail({ itemType, item }: { itemType: string; item: any }) {
  const { schema, fields } = useSchema(itemType);
  const [zoomOpen, setZoomOpen] = useState(false);

  if (!schema)
    return <p className="text-muted-foreground">Schema not found for type: {itemType}</p>;

  const accent = getAccentColor(schema.color);
  const Icon = resolveIcon(schema.icon);

  const sortedFields = [...fields].sort((a, b) => a.order - b.order);
  const mainFields = sortedFields.filter(
    (f) => f.field_type !== 'textarea' && f.field_type !== 'checkbox',
  );
  const descriptionField = sortedFields.find((f) => f.field_type === 'textarea');
  const checkboxFields = sortedFields.filter((f) => f.field_type === 'checkbox');
  const itemName = getFieldValue(item, 'name') || `Item #${item.id}`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Button variant="ghost" className="mb-3 -ml-2" asChild>
            <Link to="/items/$itemType" params={{ itemType }}>
              <ArrowLeft />
              Back
            </Link>
          </Button>
          <div className="flex items-center gap-3">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-secondary">
              <Icon className="size-7" style={{ color: accent }} />
            </div>
            <div>
              <h1 className="text-2xl">{itemName}</h1>
              <p className="text-sm text-muted-foreground">{schema.display_name} detail</p>
            </div>
          </div>
        </div>
        <Button variant="outline" className="text-destructive" asChild>
          <Link to="/items/$itemType/$id/delete" params={{ itemType, id: String(item.id) }}>
            <Trash2 />
            Delete
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardContent className="p-6">
            <h2 className="mb-4 text-base font-medium">Basic information</h2>
            <div className="flex flex-col gap-5">
              {[...mainFields, ...checkboxFields].map((field) => {
                const v = getFieldValue(item, field.key);
                if (field.field_type === 'checkbox') {
                  return (
                    <div key={field.key} className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">{field.label}</span>
                      <Badge variant={v ? 'default' : 'outline'} className="gap-1">
                        {v ? (
                          <CircleCheck className="size-3.5" />
                        ) : (
                          <CircleX className="size-3.5" />
                        )}
                        {v ? 'Yes' : 'No'}
                      </Badge>
                    </div>
                  );
                }
                return (
                  <div key={field.key}>
                    <p className="mb-1 text-xs text-muted-foreground">{field.label}</p>
                    <p>{formatFieldValue(field, v)}</p>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {descriptionField && (
          <Card>
            <CardContent className="p-6">
              <h2 className="mb-4 text-base font-medium">{descriptionField.label}</h2>
              <p className="text-sm">
                {getFieldValue(item, descriptionField.key) || (
                  <span className="text-muted-foreground italic">No description available</span>
                )}
              </p>
            </CardContent>
          </Card>
        )}

        <Card className="md:col-span-2">
          <CardContent className="p-6">
            <h2 className="mb-4 text-base font-medium">Image</h2>
            {item.image_url ? (
              <button
                type="button"
                aria-label="Zoom image"
                onClick={() => setZoomOpen(true)}
                className="group relative block max-w-[480px] overflow-hidden rounded-xl bg-card outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <img src={item.image_url} alt={itemName} className="block w-full" />
                <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  <Maximize2 />
                </span>
              </button>
            ) : (
              <div className="flex h-[200px] flex-col items-center justify-center rounded-xl bg-muted text-muted-foreground">
                <Package className="size-12" />
                <p className="mt-2 text-xs">No image</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardContent className="p-6">
            <h2 className="mb-4 text-base font-medium">Metadata</h2>
            <div className="flex flex-col gap-3">
              <MetadataRow label="ID" value={String(item.id)} />
              <MetadataRow label="Created" value={new Date(item.created_at).toLocaleString()} />
              <MetadataRow label="Updated" value={new Date(item.updated_at).toLocaleString()} />
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={zoomOpen} onOpenChange={setZoomOpen}>
        <DialogContent className="max-w-5xl overflow-hidden border-0 bg-black p-0 sm:max-w-5xl [&>button]:text-white">
          <DialogTitle className="sr-only">{itemName}</DialogTitle>
          <DialogDescription className="sr-only">Enlarged image</DialogDescription>
          <img src={item.image_url} alt={itemName} className="block w-full" />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MetadataRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
