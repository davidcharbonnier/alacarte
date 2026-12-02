import { createFileRoute } from '@tanstack/react-router';
import { Stub } from '../components/stub';

// Settings opens Privacy, so its parent is Settings (NAV-06).
export const Route = createFileRoute('/_app/privacy')({
  component: () => <Stub titleKey="privacySettings" back={{ to: '/settings' }} />,
});
