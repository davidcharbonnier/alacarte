import { createFileRoute } from '@tanstack/react-router';
import { requireNumericId } from '../lib/params';
import { ItemDetailPage } from '../pages/item-detail';

export const Route = createFileRoute('/_app/items/$itemType/$itemId')({
  beforeLoad: ({ params }) => requireNumericId(params.itemId, 'invalidItemId'),
  component: () => {
    const { itemType, itemId } = Route.useParams();
    return <ItemDetailPage itemType={itemType} itemId={itemId} />;
  },
});
