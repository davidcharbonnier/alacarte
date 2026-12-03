import { createFileRoute } from '@tanstack/react-router';
import { requireNumericId } from '../lib/params';
import { ItemFormPage } from '../pages/item-form';

export const Route = createFileRoute('/_app/items/$itemType/edit/$itemId')({
  beforeLoad: ({ params }) => requireNumericId(params.itemId, 'invalidItemId'),
  component: () => {
    const { itemType, itemId } = Route.useParams();
    return <ItemFormPage itemType={itemType} itemId={itemId} />;
  },
});
