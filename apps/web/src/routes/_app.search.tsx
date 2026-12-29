import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useCallback } from 'react';
import { SearchPage } from '../pages/search';

export const Route = createFileRoute('/_app/search')({
  // The router parses `?q=12` as a number.
  validateSearch: (s: Record<string, unknown>): { q?: string } =>
    s.q === undefined || s.q === '' ? {} : { q: String(s.q) },
  component: SearchRoute,
});

function SearchRoute() {
  const navigate = useNavigate();
  const onQuery = useCallback(
    (q: string) => navigate({ to: '/search', search: q ? { q } : {}, replace: true }),
    [navigate],
  );
  return <SearchPage initialQuery={Route.useSearch().q} onQuery={onQuery} />;
}
