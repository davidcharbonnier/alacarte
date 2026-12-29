import type { components } from '@alacarte/api-client';
import { Button } from '@alacarte/ui/components/button';
import { RatingBadge } from '@alacarte/ui/components/rating-badge';
import { StatePanel } from '@alacarte/ui/components/state-panel';
import { type InfiniteData, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CrossTypeFeed } from '../components/cross-type-feed';
import { Screen } from '../components/screen';
import { MY_ITEMS_KEY, useMyItems } from '../lib/items';
import { formatGrade } from '../lib/ratings';

/** Home's "See all": the items the viewer rated, all types, latest rating change first. */
export function MyListPage() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const query = useMyItems();
  // As LIST-13: trim to page 1 and refetch, so a failed refresh keeps the list on screen.
  const refresh = () => {
    qc.setQueriesData<InfiniteData<components['schemas']['Page_RatedItem']>>(
      { queryKey: MY_ITEMS_KEY },
      (d) => d && { pages: d.pages.slice(0, 1), pageParams: d.pageParams.slice(0, 1) },
    );
    return query.refetch();
  };
  return (
    <Screen
      title={t('myItemsTab')}
      back={{ to: '/home' }}
      wide
      actions={
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('refresh')}
          title={t('refresh')}
          disabled={query.isFetching}
          onClick={refresh}
        >
          <RefreshCw className={query.isFetching ? 'animate-spin' : undefined} />
        </Button>
      }
    >
      <CrossTypeFeed
        query={query}
        aside={({ rating }) => (
          <RatingBadge
            variant="personal"
            label={t('yourRating')}
            value={formatGrade(i18n.language, rating.grade)}
          />
        )}
        empty={
          <StatePanel
            illustration="notebook"
            title={t('myListEmpty')}
            body={t('myListEmptyBody')}
            action={
              <Button asChild>
                <Link to="/browse">{t('rateSomethingNew')}</Link>
              </Button>
            }
          />
        }
      />
    </Screen>
  );
}
