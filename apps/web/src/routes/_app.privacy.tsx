import { createFileRoute } from '@tanstack/react-router';
import { PrivacyPage } from '../pages/privacy';

// Settings opens Privacy, so its parent is Settings (NAV-06).
export const Route = createFileRoute('/_app/privacy')({ component: PrivacyPage });
