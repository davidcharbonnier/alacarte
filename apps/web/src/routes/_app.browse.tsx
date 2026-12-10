import { createFileRoute } from '@tanstack/react-router';
import { BrowsePage } from '../pages/browse';

export const Route = createFileRoute('/_app/browse')({ component: BrowsePage });
