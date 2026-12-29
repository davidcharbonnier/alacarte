import { Button } from '@alacarte/ui-native/components/button';
import { PageHeader } from '@alacarte/ui-native/components/page-header';
import { RatingBadge } from '@alacarte/ui-native/components/rating-badge';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Text } from '@alacarte/ui-native/components/text';
import { type InfiniteData, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { CrossTypeFeed } from '../components/cross-type-feed';
import { Screen } from '../components/screen';
import { $api } from '../lib/api';
import { MY_ITEMS_KEY, nextPage, PAGE_SIZE, STALE_TIME } from '../lib/items';
import { formatGrade } from '../lib/ratings';

/** Home's "See all": the items the viewer rated, all types, latest rating change first. */
export default function MyList() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const query = $api.useInfiniteQuery(
    'get',
    '/api/me/items',
    { params: { query: { per_page: PAGE_SIZE } } },
    {
      pageParamName: 'page',
      initialPageParam: 1,
      getNextPageParam: nextPage,
      staleTime: STALE_TIME,
    },
  );
  // As LIST-13: reload page 1 only, a failed refresh keeps the list on screen.
  const refresh = () => {
    queryClient.setQueriesData<InfiniteData<unknown>>(
      { queryKey: MY_ITEMS_KEY },
      (d) => d && { pages: d.pages.slice(0, 1), pageParams: d.pageParams.slice(0, 1) },
    );
    return query.refetch();
  };
  return (
    <Screen fullBleed>
      <PageHeader
        className="px-2"
        title={t('myItemsTab')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
        backLabel={t('back')}
      />
      <CrossTypeFeed
        query={query}
        onRefresh={refresh}
        aside={({ rating }) => (
          <RatingBadge
            variant="personal"
            label={t('myRating')}
            value={formatGrade(rating.grade, i18n.language)}
          />
        )}
        empty={
          <StatePanel
            illustration="notebook"
            title={t('myListEmpty')}
            body={t('myListEmptyBody')}
            action={
              <Button onPress={() => router.replace('/browse')}>
                <Text>{t('rateSomethingNew')}</Text>
              </Button>
            }
          />
        }
      />
    </Screen>
  );
}
