import { createFileRoute } from '@tanstack/react-router';
import { Stub } from '../components/stub';

// Create and edit are static segments, so the router ranks them above `$itemId` (NAV-03). Parent: the list (the pop covers the usual push).
export const Route = createFileRoute('/_app/items/$itemType/create')({
  component: () => {
    const { itemType } = Route.useParams();
    return <Stub titleKey="create" back={{ to: '/items/$itemType', params: { itemType } }} />;
  },
});
