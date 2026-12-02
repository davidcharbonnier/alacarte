import type { InfiniteData } from '@tanstack/react-query';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { $api } from '../lib/api';
import {
  COMMUNITY_KEY,
  type ItemPage,
  mergePages,
  nextPage,
  PAGE_SIZE,
  SCHEMAS_KEY,
  STALE_TIME,
} from '../lib/items';
import type { SchemaSummary } from '../lib/schemas';
import { spacing, useTheme } from '../theme';
import { Button } from './button';
import { Icon } from './icon';
import { ItemCard } from './item-card';

// LIST-05/06: the add button never covers the last card.
const ADD_BUTTON_PADDING = 96;

const Gap = () => <View style={{ height: spacing.md }} />;

/** All tab of the item list (LIST-05, 06, 09, 11, 13): paged items, add button, states. */
export function AllItems({ schema }: { schema: SchemaSummary }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const type = schema.name;
  const init = { params: { path: { type }, query: { per_page: PAGE_SIZE } } };
  const query = $api.useInfiniteQuery('get', '/api/items/{type}', init, {
    pageParamName: 'page',
    initialPageParam: 1,
    getNextPageParam: nextPage,
    staleTime: STALE_TIME,
  });
  const items = useMemo(() => mergePages(query.data?.pages), [query.data]);
  const itemLabel = schema.display_name;
  const create = () =>
    router.push({ pathname: '/items/[itemType]/create', params: { itemType: type } });

  // LIST-13: clear the stats, refresh the schemas and reload page 1 only (the other pages reload
  // as the user scrolls again).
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
      queryClient.invalidateQueries({ queryKey: COMMUNITY_KEY }),
    ]);
    setRefreshing(false);
  }

  if (!query.data) {
    return query.isError ? (
      <View
        style={{
          alignItems: 'center',
          gap: spacing.md,
          padding: spacing.md,
          paddingTop: spacing.xl,
        }}
      >
        <Icon name="error-outline" size={64} color={theme.destructive} />
        <Text style={{ color: theme.foreground }}>{t('failedToLoadItems')}</Text>
        <Button label={t('retry')} onPress={() => query.refetch()} />
      </View>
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
        onEndReached={() => {
          // !isFetching also holds paging back while a refresh reloads page 1.
          // shortcut: a dropped call is not retried until the content length changes or the user scrolls; fine for a spinner footer.
          if (query.hasNextPage && !query.isFetching && !query.isFetchNextPageError)
            query.fetchNextPage();
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        ListEmptyComponent={
          <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.xl }}>
            <Icon name="inbox" size={64} color={theme.mutedForeground} />
            <Text style={{ color: theme.foreground, fontSize: 18, fontWeight: '600' }}>
              {t('noItemsAvailable', { itemType: itemLabel })}
            </Text>
            <Text style={{ color: theme.mutedForeground, textAlign: 'center' }}>
              {t('addFirstItem', { itemType: itemLabel })}
            </Text>
            <Button label={t('addFirstItemButton', { itemType: itemLabel })} onPress={create} />
          </View>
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
    </View>
  );
}
