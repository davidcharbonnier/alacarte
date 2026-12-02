import { createFileRoute } from '@tanstack/react-router';
import { Stub } from '../components/stub';
import { requireNumericId } from '../lib/params';

export const Route = createFileRoute('/_app/rating/create/$itemType/$itemId')({
  beforeLoad: ({ params }) => requireNumericId(params.itemId, 'invalidItemId'),
  component: () => {
    const { itemType, itemId } = Route.useParams();
    return (
      <Stub
        titleKey="addRating"
        back={{ to: '/items/$itemType/$itemId', params: { itemType, itemId } }}
      />
    );
  },
});
