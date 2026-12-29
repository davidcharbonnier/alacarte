import type { components } from '@alacarte/api-client';
import { localized } from '@alacarte/domain';
import { Button } from '@alacarte/ui-native/components/button';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Text } from '@alacarte/ui-native/components/text';
import { useRouter } from 'expo-router';
import { type ReactElement, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { $api } from '../lib/api';
import { mergeEntries, STALE_TIME } from '../lib/items';
import { cause } from '../lib/request-error';
import { ItemCard } from './item-card';

type Entry = components['schemas']['CrossTypeItem'];

const Gap = () => <View className="h-3" />;

/**
 * Body of a cross-type list (My list, search): the type list's cards with the type name, paged as
 * the type list is, with the same loading and error states.
 */
export function CrossTypeFeed<E extends Entry>({
  query,
  aside,
  empty,
  onRefresh,
  summary,
}: {
  query: {
    data?: { pages: { items: E[]; total: number }[] };
    error: unknown;
    isError: boolean;
    isFetching: boolean;
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    isFetchNextPageError: boolean;
    fetchNextPage: () => unknown;
    refetch: (options?: { cancelRefetch: boolean }) => Promise<unknown>;
  };
  aside: (entry: E) => ReactNode;
  empty: ReactElement;
  /** Pull-to-refresh, off without it. */
  onRefresh?: () => Promise<unknown>;
  /** Shows "n of total" above the results. */
  summary?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const schemas = $api.useQuery('get', '/api/schemas', {}, { staleTime: STALE_TIME }).data?.schemas;
  const entries = mergeEntries(query.data?.pages);
  const spinner = (
    <ActivityIndicator
      testID="cross-type-spinner"
      size="large"
      colorClassName="accent-primary"
      className="p-4"
    />
  );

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
      spinner
    );
  }
  return (
    <FlatList
      testID="cross-type-list"
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      data={entries}
      keyExtractor={(e) => String(e.item.id)}
      renderItem={({ item: entry }) => {
        const { type, item } = entry;
        // The entry names its type; the schema only adds the badge and subtitle fields.
        const schema = schemas?.find((s) => s.name === type.name) ?? {
          ...type,
          id: 0,
          is_active: true,
          fields: [],
          groups: [],
          unique_fields: [],
        };
        return (
          <ItemCard
            item={item}
            schema={schema}
            typeName={localized(type.display_name, i18n.language)}
            aside={aside(entry)}
            onPress={() =>
              router.push({
                pathname: '/items/[itemType]/[itemId]',
                params: { itemType: type.name, itemId: String(item.id) },
              })
            }
          />
        );
      }}
      ItemSeparatorComponent={Gap}
      contentContainerStyle={{ flexGrow: 1, padding: 16 }}
      // Only rendered rows run a stats query (CACHE-03): keep the window small.
      initialNumToRender={8}
      windowSize={5}
      onEndReachedThreshold={0.3}
      onEndReached={async () => {
        // As `ItemFeed`: join a background refetch first, fetchNextPage would cancel it.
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
      refreshControl={
        onRefresh && (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await onRefresh();
              setRefreshing(false);
            }}
          />
        )
      }
      ListHeaderComponent={
        summary && entries.length > 0 ? (
          <Text className="text-muted-foreground pb-3">
            {t('showingResults', {
              filtered: entries.length,
              total: query.data.pages.at(-1)?.total ?? entries.length,
            })}
          </Text>
        ) : null
      }
      ListEmptyComponent={empty}
      ListFooterComponent={
        entries.length === 0 ? null : (
          <View className="items-center p-4">
            {query.isFetchNextPageError ? (
              <Button variant="ghost" onPress={() => query.fetchNextPage()}>
                <Text>{t('retry')}</Text>
              </Button>
            ) : query.hasNextPage ? (
              <ActivityIndicator colorClassName="accent-primary" />
            ) : null}
          </View>
        )
      }
    />
  );
}
