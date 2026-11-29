import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { useQuery } from '@tanstack/react-query';
import { GenericItemDetail } from '../components/shared/generic-item-detail';
import { PageSpinner } from '../components/shared/spinner';
import { dynamicItemApi } from '../lib/api/schema-api';
import { useSchema } from '../lib/context/schema-context';

export function ItemDetailPage({ itemType, id }: { itemType: string; id: string }) {
  const itemId = parseInt(id, 10);
  const { schema, isLoading: schemaLoading } = useSchema(itemType);

  const {
    data: item,
    isLoading,
    error,
  } = useQuery({
    queryKey: [itemType, 'detail', itemId],
    queryFn: () => dynamicItemApi.get(itemType, itemId),
    enabled: !!schema,
  });

  if (schemaLoading || isLoading) {
    return <PageSpinner />;
  }
  if (!schema)
    return (
      <Alert variant="warning">
        <AlertDescription>Schema not found for type: {itemType}</AlertDescription>
      </Alert>
    );
  if (error)
    return (
      <Alert variant="destructive">
        <AlertDescription>{(error as Error).message}</AlertDescription>
      </Alert>
    );
  if (!item)
    return (
      <Alert variant="warning">
        <AlertDescription>Item not found</AlertDescription>
      </Alert>
    );

  return <GenericItemDetail itemType={itemType} item={item} />;
}
