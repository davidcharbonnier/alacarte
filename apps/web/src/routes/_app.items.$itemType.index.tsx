import { createFileRoute } from '@tanstack/react-router';
import { ItemListPage } from '../pages/items';

export const Route = createFileRoute('/_app/items/$itemType/')({
  component: () => <ItemListPage itemType={Route.useParams().itemType} />,
});
