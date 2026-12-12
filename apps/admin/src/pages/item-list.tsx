import { localized } from '@alacarte/domain';
import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { TypeIcon } from '@alacarte/ui/components/type-icon';
import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { GenericItemTable } from '../components/shared/generic-item-table';
import { errorMessage } from '../lib/api/client';
import { useSchema } from '../lib/context/schema-context';

export function ItemListPage({ itemType }: { itemType: string }) {
  const { t, i18n } = useTranslation();
  const { schema, isLoading, error } = useSchema(itemType);

  if (isLoading) return <p className="text-muted-foreground">{t('admin.loadingSchema')}</p>;
  if (error)
    return (
      <Alert variant="destructive">
        <AlertDescription>
          {t('admin.loadSchemaFailed', { message: errorMessage(error) })}
        </AlertDescription>
      </Alert>
    );
  if (!schema)
    return (
      <Alert variant="warning">
        <AlertDescription>{t('admin.schemaTypeNotFound', { type: itemType })}</AlertDescription>
      </Alert>
    );

  const plural = localized(schema.plural_name, i18n.language);
  return (
    <div className="flex flex-col gap-8 pb-24">
      <div className="flex items-center gap-4">
        <TypeIcon icon={schema.icon} color={schema.color} size={24} tile />
        <div>
          <h1 className="text-2xl">{plural}</h1>
          <p className="text-sm text-muted-foreground">
            {t('admin.manageItems', { name: plural.toLowerCase() })}
          </p>
        </div>
      </div>

      <div className="flex justify-end">
        <Button variant="outline" asChild>
          <Link to="/items/$itemType/seed" params={{ itemType }}>
            <Plus />
            {t('admin.seedData')}
          </Link>
        </Button>
      </div>

      <Card>
        <CardContent className="p-6">
          <GenericItemTable itemType={itemType} />
        </CardContent>
      </Card>

      <Button asChild size="icon" className="fixed right-6 bottom-6 size-14 rounded-2xl">
        <Link to="/items/$itemType/seed" params={{ itemType }} aria-label={t('admin.addItem')}>
          <Plus className="size-6" />
        </Link>
      </Button>
    </div>
  );
}
