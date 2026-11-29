import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { GenericSeedForm } from '../components/shared/generic-seed-form';
import { PageSpinner } from '../components/shared/spinner';
import { useSchema } from '../lib/context/schema-context';

export function ItemSeedPage({ itemType }: { itemType: string }) {
  const { schema, isLoading } = useSchema(itemType);

  if (isLoading) {
    return <PageSpinner />;
  }
  if (!schema)
    return (
      <Alert variant="warning">
        <AlertDescription>Schema not found for type: {itemType}</AlertDescription>
      </Alert>
    );

  return <GenericSeedForm itemType={itemType} />;
}
