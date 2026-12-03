import { createFileRoute } from '@tanstack/react-router';
import { ItemFormPage } from '../pages/item-form';

// Create and edit are static segments, so the router ranks them above `$itemId` (NAV-03).
export const Route = createFileRoute('/_app/items/$itemType/create')({
  component: () => <ItemFormPage itemType={Route.useParams().itemType} />,
});
