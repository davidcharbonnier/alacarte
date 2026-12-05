import { typeName } from '@alacarte/domain';
import type { InfiniteData } from '@tanstack/react-query';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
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
import { spacing, useTheme } from '../theme';
import { Button } from './button';
import { Icon } from './icon';
import { CommunityBadge, ItemCard, RatingAside } from './item-card';
import { StatePanel } from './state-panel';

// LIST-05/06: the add button never covers the last card.
const ADD_BUTTON_PADDING = 96;

const Gap = () => <View style={{ height: spacing.md }} />;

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
  const { t } = useTranslation();
  const theme = useTheme();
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
  const itemLabel = typeName(schema.name, schema.display_name, t);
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
        icon="error-outline"
        title={t('failedToLoadItems')}
        message={cause(t, query.error)}
        action={{ label: t('retry'), onPress: () => query.refetch() }}
      />
    ) : (
      <ActivityIndicator
        testID="items-spinner"
        size="large"
        color={theme.primary}
        style={{ padding: spacing.md }}
      />
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <FlatList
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
        contentContainerStyle={{
          flexGrow: 1,
          padding: spacing.md,
          paddingBottom: ADD_BUTTON_PADDING,
        }}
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
            <View style={{ gap: spacing.sm, paddingBottom: spacing.md }}>
              {showRatingsError && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text style={{ flex: 1, color: theme.destructive }}>
                    {t('failedToLoadRatings')}
                    {ratingsCause && `. ${ratingsCause}`}
                  </Text>
                  <Button label={t('retry')} variant="text" onPress={retryRatings} />
                </View>
              )}
              {showSummary && (
                <Text style={{ color: theme.mutedForeground }}>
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
              icon="search-off"
              title={t('noResultsFound')}
              message={t('adjustSearchFilters')}
              action={{ label: t('clearAllFilters'), onPress: onClear }}
            />
          ) : rated ? (
            <StatePanel
              icon="bookmark-border"
              title={t('yourListEmpty', { itemType: itemLabel })}
              message={t('rateItemsToBuild', { itemType: itemLabel })}
              action={{
                label: t('exploreItems', { itemType: itemLabel }),
                onPress: () => onExplore?.(),
              }}
            />
          ) : (
            <StatePanel
              icon="inbox"
              title={t('noItemsAvailable', { itemType: itemLabel })}
              message={t('addFirstItem', { itemType: itemLabel })}
              action={{ label: t('addFirstItemButton', { itemType: itemLabel }), onPress: create }}
            />
          )
        }
        ListFooterComponent={
          items.length === 0 ? null : (
            <View style={{ alignItems: 'center', padding: spacing.md }}>
              {query.isFetchNextPageError ? (
                <Button label={t('retry')} variant="text" onPress={() => query.fetchNextPage()} />
              ) : query.hasNextPage ? (
                <ActivityIndicator testID="items-next-spinner" color={theme.primary} />
              ) : (
                <Text style={{ color: theme.mutedForeground }}>{t('allItemsLoaded')}</Text>
              )}
            </View>
          )
        }
      />
      {!rated && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('addItem', { itemType: itemLabel })}
          onPress={create}
          style={{
            position: 'absolute',
            right: spacing.md,
            bottom: spacing.md,
            width: 56,
            height: 56,
            borderRadius: 28,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.primary,
          }}
        >
          <Icon name="add" color={theme.primaryForeground} />
        </Pressable>
      )}
    </View>
  );
}
