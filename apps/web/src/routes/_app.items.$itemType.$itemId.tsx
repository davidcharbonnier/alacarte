import { createFileRoute } from '@tanstack/react-router';
import { Stub } from '../components/stub';
import { requireNumericId } from '../lib/params';

export const Route = createFileRoute('/_app/items/$itemType/$itemId')({
  beforeLoad: ({ params }) => requireNumericId(params.itemId, 'invalidItemId'),
  component: () => {
    const { itemType } = Route.useParams();
    return <Stub titleKey="item" back={{ to: '/items/$itemType', params: { itemType } }} avatar />;
  },
});
