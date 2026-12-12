import type { components } from '@alacarte/api-client';
import { displayValue, localized, type SchemaField } from '@alacarte/domain';
import { Badge } from '@alacarte/ui/components/badge';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@alacarte/ui/components/dialog';
import { TypeIcon } from '@alacarte/ui/components/type-icon';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, CircleCheck, CircleX, Maximize2, Package, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSchema } from '../../lib/context/schema-context';
import { i18n } from '../../lib/i18n';

type ItemOut = components['schemas']['ItemOut'];

function getFieldValue(item: ItemOut, fieldKey: string) {
  return item.field_values[fieldKey];
}

function formatFieldValue(field: SchemaField, value: unknown) {
  if (field.field_type === 'checkbox') return i18n.t(value ? 'yes' : 'no');
  return displayValue(field, value, i18n.language) || i18n.t('notSpecified');
}

export function GenericItemDetail({ itemType, item }: { itemType: string; item: ItemOut }) {
  const { t } = useTranslation();
  const { schema, fields } = useSchema(itemType);
  const [zoomOpen, setZoomOpen] = useState(false);

  if (!schema)
    return (
      <p className="text-muted-foreground">{t('admin.schemaTypeNotFound', { type: itemType })}</p>
    );

  const sortedFields = [...fields].sort((a, b) => a.order - b.order);
  const mainFields = sortedFields.filter(
    (f) => f.field_type !== 'textarea' && f.field_type !== 'checkbox',
  );
  const descriptionField = sortedFields.find((f) => f.field_type === 'textarea');
  const checkboxFields = sortedFields.filter((f) => f.field_type === 'checkbox');
  const itemName = String(getFieldValue(item, 'name') || t('admin.itemNumber', { id: item.id }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Button variant="ghost" className="mb-3 -ml-2" asChild>
            <Link to="/items/$itemType" params={{ itemType }}>
              <ArrowLeft />
              {t('back')}
            </Link>
          </Button>
          <div className="flex items-center gap-3">
            <TypeIcon icon={schema.icon} color={schema.color} size={28} tile />
            <div>
              <h1 className="text-2xl">{itemName}</h1>
              <p className="text-sm text-muted-foreground">
                {t('admin.detailOf', { name: localized(schema.display_name, i18n.language) })}
              </p>
            </div>
          </div>
        </div>
        <Button variant="outline" className="text-destructive" asChild>
          <Link to="/items/$itemType/$id/delete" params={{ itemType, id: String(item.id) }}>
            <Trash2 />
            {t('delete')}
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardContent className="p-6">
            <h2 className="mb-4 text-base font-medium">{t('admin.basicInfo')}</h2>
            <div className="flex flex-col gap-5">
              {[...mainFields, ...checkboxFields].map((field) => {
                const v = getFieldValue(item, field.key);
                if (field.field_type === 'checkbox') {
                  return (
                    <div key={field.key} className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">
                        {localized(field.label, i18n.language)}
                      </span>
                      <Badge variant={v ? 'default' : 'outline'} className="gap-1">
                        {v ? (
                          <CircleCheck className="size-3.5" />
                        ) : (
                          <CircleX className="size-3.5" />
                        )}
                        {t(v ? 'yes' : 'no')}
                      </Badge>
                    </div>
                  );
                }
                return (
                  <div key={field.key}>
                    <p className="mb-1 text-xs text-muted-foreground">
                      {localized(field.label, i18n.language)}
                    </p>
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
              <h2 className="mb-4 text-base font-medium">
                {localized(descriptionField.label, i18n.language)}
              </h2>
              <p className="text-sm">
                {String(getFieldValue(item, descriptionField.key) ?? '') || (
                  <span className="text-muted-foreground italic">{t('admin.noDescription')}</span>
                )}
              </p>
            </CardContent>
          </Card>
        )}

        <Card className="md:col-span-2">
          <CardContent className="p-6">
            <h2 className="mb-4 text-base font-medium">{t('imageLabel')}</h2>
            {item.image_url ? (
              <button
                type="button"
                aria-label={t('zoomIn')}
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
                <p className="mt-2 text-xs">{t('noImage')}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardContent className="p-6">
            <h2 className="mb-4 text-base font-medium">{t('admin.metadata')}</h2>
            <div className="flex flex-col gap-3">
              <MetadataRow label="ID" value={String(item.id)} />
              <MetadataRow
                label={t('admin.created')}
                value={new Date(item.created_at).toLocaleString(i18n.language)}
              />
              <MetadataRow
                label={t('admin.updated')}
                value={new Date(item.updated_at).toLocaleString(i18n.language)}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={zoomOpen} onOpenChange={setZoomOpen}>
        <DialogContent
          closeLabel={t('close')}
          className="max-w-5xl overflow-hidden border-0 bg-black p-0 sm:max-w-5xl [&>button]:text-white"
        >
          <DialogTitle className="sr-only">{itemName}</DialogTitle>
          <DialogDescription className="sr-only">{t('admin.enlargedImage')}</DialogDescription>
          <img src={item.image_url ?? undefined} alt={itemName} className="block w-full" />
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
