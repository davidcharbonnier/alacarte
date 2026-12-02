import { createFileRoute } from '@tanstack/react-router';
import { Stub } from '../components/stub';

export const Route = createFileRoute('/_app/items/$itemType/')({
  component: () => <Stub titleKey="item" back={{ to: '/home' }} avatar />,
});
