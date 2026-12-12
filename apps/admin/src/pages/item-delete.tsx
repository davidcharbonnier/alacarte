import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { useTranslation } from 'react-i18next';
import { GenericDeleteImpact } from '../components/shared/generic-delete-impact';
import { PageSpinner } from '../components/shared/spinner';
import { $api, errorMessage } from '../lib/api/client';
import { useSchema } from '../lib/context/schema-context';

export function ItemDeletePage({ itemType, id }: { itemType: string; id: string }) {
  const { t } = useTranslation();
  const itemId = parseInt(id, 10);
  const { schema, isLoading: schemaLoading } = useSchema(itemType);

  const { data: item } = $api.useQuery(
    'get',
    '/api/items/{type}/{id}',
    { params: { path: { type: itemType, id: itemId } } },
    { enabled: !!schema },
  );

  const {
    data: impact,
    isLoading,
    error,
  } = $api.useQuery(
    'get',
    '/admin/items/{type}/{id}/delete-impact',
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
  if (!impact || !item)
    return (
      <Alert variant="warning">
        <AlertDescription>{t('admin.deleteImpactFailed')}</AlertDescription>
      </Alert>
    );

  return <GenericDeleteImpact itemType={itemType} item={item} impact={impact} />;
}
