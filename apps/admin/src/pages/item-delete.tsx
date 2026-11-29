import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { useQuery } from '@tanstack/react-query';
import { GenericDeleteImpact } from '../components/shared/generic-delete-impact';
import { PageSpinner } from '../components/shared/spinner';
import { dynamicItemApi } from '../lib/api/schema-api';
import { useSchema } from '../lib/context/schema-context';

export function ItemDeletePage({ itemType, id }: { itemType: string; id: string }) {
  const itemId = parseInt(id, 10);
  const { schema, isLoading: schemaLoading } = useSchema(itemType);

  const { data: item } = useQuery({
    queryKey: [itemType, 'detail', itemId],
    queryFn: () => dynamicItemApi.get(itemType, itemId),
    enabled: !!schema,
  });

  const {
    data: impact,
    isLoading,
    error,
  } = useQuery({
    queryKey: [itemType, 'delete-impact', itemId],
    queryFn: () => dynamicItemApi.getDeleteImpact(itemType, itemId),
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
  if (!impact || !item)
    return (
      <Alert variant="warning">
        <AlertDescription>Unable to load delete impact</AlertDescription>
      </Alert>
    );

  return <GenericDeleteImpact itemType={itemType} item={item} impact={impact} />;
}
