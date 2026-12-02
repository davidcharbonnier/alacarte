import { createFileRoute } from '@tanstack/react-router';
import { Stub } from '../components/stub';
import { requireNumericId } from '../lib/params';

export const Route = createFileRoute('/_app/items/$itemType/edit/$itemId')({
  beforeLoad: ({ params }) => requireNumericId(params.itemId, 'invalidItemId'),
  component: () => {
    const { itemType, itemId } = Route.useParams();
    return (
      <Stub
        titleKey="edit"
        back={{ to: '/items/$itemType/$itemId', params: { itemType, itemId } }}
      />
    );
  },
});
