import { createFileRoute } from '@tanstack/react-router';
import { requireNumericId } from '../lib/params';
import { RatingCreatePage } from '../pages/rating-create';

export const Route = createFileRoute('/_app/rating/create/$itemType/$itemId')({
  beforeLoad: ({ params }) => requireNumericId(params.itemId, 'invalidItemId'),
  component: () => {
    const { itemType, itemId } = Route.useParams();
    return <RatingCreatePage itemType={itemType} itemId={itemId} />;
  },
});
