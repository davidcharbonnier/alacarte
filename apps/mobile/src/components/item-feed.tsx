import { localized } from '@alacarte/domain';
import { Button } from '@alacarte/ui-native/components/button';
import { Icon } from '@alacarte/ui-native/components/icon';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Text } from '@alacarte/ui-native/components/text';
import type { InfiniteData } from '@tanstack/react-query';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import Plus from 'lucide-react-native/icons/plus';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { $api } from '../lib/api';
import { filtersActive, type ItemFilters, itemsQuery } from '../lib/item-filters';
import {
  COMMUNITY_KEY,
  type ItemPage,
  mergePages,
  nextPage,
  PAGE_SIZE,
  personalFirst,
  SCHEMAS_KEY,
  STALE_TIME,
  VIEWER_RATINGS_KEY,
} from '../lib/items';
import { useViewerRatings } from '../lib/ratings';
import { cause } from '../lib/request-error';
import type { SchemaSummary } from '../lib/schemas';
import { CommunityBadge, ItemCard, RatingAside } from './item-card';

// LIST-05/06: the add button never covers the last card.
const ADD_BUTTON_PADDING = 96;

const Gap = () => <View className="h-3" />;

/**
 * Body of an item list tab: All (LIST-05, 06, 09, 11, 13: paged items, community badges, add
 * button) or, with `rated`, My list (LIST-07, 10, 12, 13: `rated=true` items, own and
 * recommendation badges, `onExplore` leads back to All, no add button). `filters` (section 9) go
 * to the API with every page request; `onClear` resets them from the no-results panel.
 */
export function ItemFeed({
  schema,
  rated,
  filters,
  onClear,
  onExplore,
}: {
  schema: SchemaSummary;
  rated?: boolean;
  filters: ItemFilters;
  onClear: () => void;
  onExplore?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const type = schema.name;
  const init = {
    params: { path: { type }, query: itemsQuery(filters, rated, PAGE_SIZE) },
  };
  const filtered = filtersActive(filters);
  const query = $api.useInfiniteQuery('get', '/api/items/{type}', init, {
    pageParamName: 'page',
    initialPageParam: 1,
    getNextPageParam: nextPage,
    staleTime: STALE_TIME,
  });
  // #313: nothing refetches the schema while the list stays open, and an empty category result may
  // mean a slug was renamed since: refetch it, so `useItemFilters` drops what it no longer offers.
  // Runs once per empty result, so a list that really is empty does not loop.
  const emptyFor =
    query.data?.pages.at(-1)?.total === 0 && Object.keys(filters.categories).length > 0
      ? JSON.stringify(filters.categories)
      : '';
  useEffect(() => {
    if (emptyFor) queryClient.invalidateQueries({ queryKey: SCHEMAS_KEY });
  }, [emptyFor, queryClient]);
  // LIST-14: reading the viewer ratings here warms their cache on open (and badges My list).
  const {
    ratings,
    userId,
    user,
    query: ratingsQuery,
    isError: ratingsError,
    retry: retryRatings,
  } = useViewerRatings();
  const items = useMemo(() => {
    const merged = mergePages(query.data?.pages);
    if (!rated) return merged;
    // shortcut: personal-first only reorders the loaded pages, so a later page can move rows up; upgrade when the API sorts it.
    return personalFirst(
      merged,
      new Set(ratings.filter((r) => r.user_id === userId).map((r) => r.item_id)),
    );
  }, [query.data, rated, ratings, userId]);
  const itemLabel = localized(schema.display_name, i18n.language);
  // FIL-11: loaded rows of the matching `total` (the API count for this tab and filters).
  const total = query.data?.pages.at(-1)?.total ?? items.length;
  const showSummary = filtered && items.length > 0;
  const showRatingsError = rated && ratingsError;
  const ratingsCause = cause(t, user.error, ratingsQuery.error);
  const create = () =>
    router.push({ pathname: '/items/[itemType]/create', params: { itemType: type } });

  // LIST-13: reload page 1 only (the other pages reload as the user scrolls again), refresh the
  // schemas and the ratings, and on the All tab the community stats.
  async function refresh() {
    setRefreshing(true);
    const { queryKey } = $api.queryOptions('get', '/api/items/{type}', init);
    queryClient.setQueryData<InfiniteData<ItemPage>>(
      queryKey,
      (d) => d && { pages: d.pages.slice(0, 1), pageParams: d.pageParams.slice(0, 1) },
    );
    await Promise.all([
      query.refetch(),
      queryClient.invalidateQueries({ queryKey: SCHEMAS_KEY }),
      queryClient.invalidateQueries({ queryKey: VIEWER_RATINGS_KEY }),
      !rated && queryClient.invalidateQueries({ queryKey: COMMUNITY_KEY }),
    ]);
    setRefreshing(false);
  }

  if (!query.data) {
    return query.isError ? (
      <StatePanel
        error
        illustration="error"
        title={t('failedToLoadItems')}
        body={cause(t, query.error)}
        action={
          <Button onPress={() => query.refetch()}>
            <Text>{t('retry')}</Text>
          </Button>
        }
      />
    ) : (
      <ActivityIndicator
        testID="items-spinner"
        size="large"
        colorClassName="accent-primary"
        className="p-4"
      />
    );
  }

  return (
    <View className="flex-1">
      <FlatList
        showsVerticalScrollIndicator={false}
        testID="items-list"
        data={items}
        keyExtractor={(i) => String(i.id)}
        renderItem={({ item }) => (
          <ItemCard
            item={item}
            schema={schema}
            aside={
              rated ? (
                <RatingAside item={item} ratings={ratings} userId={userId} />
              ) : (
                <CommunityBadge itemId={item.id} />
              )
            }
            onPress={() =>
              router.push({
                pathname: '/items/[itemType]/[itemId]',
                params: { itemType: type, itemId: String(item.id) },
              })
            }
          />
        )}
        ItemSeparatorComponent={Gap}
        contentContainerStyle={{ flexGrow: 1, padding: 16, paddingBottom: ADD_BUTTON_PADDING }}
        // Only rendered rows run a stats query (CACHE-03): keep the window small.
        initialNumToRender={8}
        windowSize={5}
        onEndReachedThreshold={0.3}
        onEndReached={async () => {
          // Not a plain `isFetching` guard: the background refetch of a stale cached list also sets
          // it, and a dropped call is never retried (same content length), so the footer spun
          // forever. Join that refetch first: fetchNextPage would cancel it and mark stale pages fresh.
          // `refreshing` holds paging back while a pull-to-refresh reloads page 1.
          if (
            !query.hasNextPage ||
            query.isFetchingNextPage ||
            refreshing ||
            query.isFetchNextPageError
          )
            return;
          if (query.isFetching) await query.refetch({ cancelRefetch: false });
          query.fetchNextPage();
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        ListHeaderComponent={
          showRatingsError || showSummary ? (
            <View className="gap-2 pb-3">
              {showRatingsError && (
                <View className="flex-row items-center gap-2">
                  <Text className="text-destructive flex-1">
                    {t('failedToLoadRatings')}
                    {ratingsCause && `. ${ratingsCause}`}
                  </Text>
                  <Button variant="ghost" onPress={retryRatings}>
                    <Text>{t('retry')}</Text>
                  </Button>
                </View>
              )}
              {showSummary && (
                <Text className="text-muted-foreground">
                  {t('showingResults', { filtered: items.length, total })}
                </Text>
              )}
            </View>
          ) : null
        }
        ListEmptyComponent={
          filtered ? (
            // D-29: no-results whenever search or filters are on, on both tabs (FIL-12).
            <StatePanel
              illustration="search"
              typeIcon={schema.icon}
              typeColor={schema.color}
              title={t('noResultsFound')}
              body={t('adjustSearchFilters')}
              action={
                <Button onPress={onClear}>
                  <Text>{t('clearAllFilters')}</Text>
                </Button>
              }
            />
          ) : rated ? (
            <StatePanel
              illustration="notebook"
              typeIcon={schema.icon}
              typeColor={schema.color}
              title={t('yourListEmpty', { itemType: itemLabel })}
              body={t('rateItemsToBuild', { itemType: itemLabel })}
              action={
                <Button onPress={() => onExplore?.()}>
                  <Text>{t('exploreItems', { itemType: itemLabel })}</Text>
                </Button>
              }
            />
          ) : (
            <StatePanel
              illustration="plate"
              typeIcon={schema.icon}
              typeColor={schema.color}
              title={t('noItemsAvailable', { itemType: itemLabel })}
              body={t('addFirstItem', { itemType: itemLabel })}
              action={
                <Button onPress={create}>
                  <Text>{t('addFirstItemButton', { itemType: itemLabel })}</Text>
                </Button>
              }
            />
          )
        }
        ListFooterComponent={
          items.length === 0 ? null : (
            <View className="items-center p-4">
              {query.isFetchNextPageError ? (
                <Button variant="ghost" onPress={() => query.fetchNextPage()}>
                  <Text>{t('retry')}</Text>
                </Button>
              ) : query.hasNextPage ? (
                <ActivityIndicator testID="items-next-spinner" colorClassName="accent-primary" />
              ) : (
                <Text className="text-muted-foreground">{t('allItemsLoaded')}</Text>
              )}
            </View>
          )
        }
      />
      {!rated && (
        <Button
          size="icon"
          accessibilityLabel={t('addItem', { itemType: itemLabel })}
          onPress={create}
          className="absolute bottom-4 right-4 size-14 rounded-full shadow-md shadow-black/20"
        >
          <Icon as={Plus} className="text-primary-foreground size-6" />
        </Button>
      )}
    </View>
  );
}
