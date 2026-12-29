import { createFileRoute } from '@tanstack/react-router';
import { MyListPage } from '../pages/my-list';

export const Route = createFileRoute('/_app/my-list')({ component: MyListPage });
