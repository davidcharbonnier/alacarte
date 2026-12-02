import { createFileRoute } from '@tanstack/react-router';
import { Stub } from '../components/stub';

export const Route = createFileRoute('/_app/settings')({
  component: () => <Stub titleKey="settings" back={{ to: '/home' }} />,
});
