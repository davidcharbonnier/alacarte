import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { useTranslation } from 'react-i18next';
import { GenericItemDetail } from '../components/shared/generic-item-detail';
import { PageSpinner } from '../components/shared/spinner';
import { $api, errorMessage } from '../lib/api/client';
import { useSchema } from '../lib/context/schema-context';

export function ItemDetailPage({ itemType, id }: { itemType: string; id: string }) {
  const { t } = useTranslation();
  const itemId = parseInt(id, 10);
  const { schema, isLoading: schemaLoading } = useSchema(itemType);

  const {
    data: item,
    isLoading,
    error,
  } = $api.useQuery(
    'get',
    '/api/items/{type}/{id}',
    { params: { path: { type: itemType, id: itemId } } },
    { enabled: !!schema },
  );

  if (schemaLoading || isLoading) {
    return <PageSpinner />;
  }
  if (!schema)
    return (
      <Alert variant="warning">
        <AlertDescription>{t('admin.schemaTypeNotFound', { type: itemType })}</AlertDescription>
      </Alert>
    );
  if (error)
    return (
      <Alert variant="destructive">
        <AlertDescription>{errorMessage(error)}</AlertDescription>
      </Alert>
    );
  if (!item)
    return (
      <Alert variant="warning">
        <AlertDescription>{t('itemNotFound')}</AlertDescription>
      </Alert>
    );

  return <GenericItemDetail itemType={itemType} item={item} />;
}
