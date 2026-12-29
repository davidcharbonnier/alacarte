import { Button } from '@alacarte/ui/components/button';
import { Input } from '@alacarte/ui/components/input';
import { StatePanel } from '@alacarte/ui/components/state-panel';
import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CrossTypeFeed } from '../components/cross-type-feed';
import { CommunityBadge } from '../components/item-card';
import { Screen } from '../components/screen';
import { SEARCH_DEBOUNCE } from '../lib/item-filters';
import { useSearch } from '../lib/items';

/**
 * Cross-type search (`GET /api/search`). `initialQuery` comes from the URL and `onQuery` writes the
 * debounced text back, so returning from an item shows the same results.
 */
export function SearchPage({
  initialQuery = '',
  onQuery,
}: {
  initialQuery?: string;
  onQuery: (q: string) => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(initialQuery);
  const [q, setQ] = useState(initialQuery.trim());
  const query = useSearch(q);
  useEffect(() => {
    const next = text.trim();
    if (next === q) return;
    const apply = () => {
      setQ(next);
      onQuery(next);
    };
    // An emptied box applies at once, as in the type lists (FIL-01).
    const id = setTimeout(apply, next === '' ? 0 : SEARCH_DEBOUNCE);
    return () => clearTimeout(id);
  }, [text, q, onQuery]);
  return (
    <Screen title={t('search')} back={{ to: '/browse' }} wide>
      <search className="relative block">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          aria-label={t('searchAllTypes')}
          placeholder={t('searchAllTypes')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
          // Not on return from a result: a phone keyboard would cover the restored list.
          autoFocus={!initialQuery}
          className="px-9 [&::-webkit-search-cancel-button]:hidden"
        />
        {text !== '' && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('clearSearch')}
            title={t('clearSearch')}
            className="absolute top-0 right-0"
            onClick={() => setText('')}
          >
            <X />
          </Button>
        )}
      </search>
      {q === '' ? (
        <StatePanel illustration="search" title={t('searchAllTypes')} body={t('searchPrompt')} />
      ) : (
        <CrossTypeFeed
          query={query}
          summary
          aside={({ item }) => <CommunityBadge itemId={item.id} />}
          empty={
            <StatePanel
              illustration="search"
              title={t('noResultsFound')}
              body={t('searchNoResultsBody')}
            />
          }
        />
      )}
    </Screen>
  );
}
