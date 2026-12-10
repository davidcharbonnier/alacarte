import { privacySummary, typeName } from '@alacarte/domain';
import { Button } from '@alacarte/ui-native/components/button';
import { Icon } from '@alacarte/ui-native/components/icon';
import { ItemCard } from '@alacarte/ui-native/components/item-card';
import { RatingBadge } from '@alacarte/ui-native/components/rating-badge';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Text } from '@alacarte/ui-native/components/text';
import { TypeIcon } from '@alacarte/ui-native/components/type-icon';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import Lock from 'lucide-react-native/icons/lock';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import Star from 'lucide-react-native/icons/star';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { Card } from '../../components/card';
import { Screen } from '../../components/screen';
import { $api } from '../../lib/api';
import { STATS_KEY, VIEWER_RATINGS_KEY } from '../../lib/items';
import { formatGrade, useViewerRatings } from '../../lib/ratings';
import { cause } from '../../lib/request-error';
import { activeSchemas, type SchemaSummary } from '../../lib/schemas';

const MINUTE = 60 * 1000;
const RECENT = 10;
// Type counts are refetched on every hub visit and after mutations (HOME-03, D-27).

// Missing stats (loading or failed) show 0 (HOME-03).
function TypeTile({ schema }: { schema: SchemaSummary }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { data } = $api.useQuery('get', '/api/stats/type/{type}', {
    params: { path: { type: schema.name } },
  });
  return (
    <Card
      onPress={() =>
        router.replace({ pathname: '/items/[itemType]', params: { itemType: schema.name } })
      }
    >
      <View className="flex-row items-center gap-4">
        <TypeIcon icon={schema.icon} color={schema.color} size={24} tile />
        <View className="flex-1">
          <Text variant="large">{typeName(schema.name, schema.display_name, t)}</Text>
          <Text className="text-muted-foreground text-sm">
            {t('itemsAvailable', { count: data?.total_items ?? 0 })}
          </Text>
          <Text className="text-primary text-sm font-medium">
            {t('ratedOfTotal', {
              rated: data?.user_rated_count ?? 0,
              total: data?.total_items ?? 0,
            })}
          </Text>
        </View>
        <Icon as={ChevronRight} className="text-muted-foreground" />
      </View>
    </Card>
  );
}

/** My latest ratings and the ones shared with me, newest first (plan: Home). */
function RecentActivity({ schemas }: { schemas: SchemaSummary[] }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { ratings, userId, query, user, isError, retry } = useViewerRatings();
  const recent = ratings
    .map((r) => ({ r, schema: schemas.find((s) => s.id === r.item.schema_id) }))
    .filter((x) => x.schema)
    .sort((a, b) => (b.r.UpdatedAt ?? b.r.CreatedAt).localeCompare(a.r.UpdatedAt ?? a.r.CreatedAt))
    .slice(0, RECENT);
  return (
    <View className="gap-3">
      <Text variant="h4" role="heading" className="text-primary">
        {t('recentActivity')}
      </Text>
      {isError && recent.length === 0 ? (
        <StatePanel
          error
          icon={CircleAlert}
          title={t('failedToLoadRatings')}
          body={cause(t, user.error, query.error)}
          action={
            <Button onPress={retry}>
              <Text>{t('retry')}</Text>
            </Button>
          }
        />
      ) : recent.length === 0 ? (
        query.isPending ? (
          <ActivityIndicator colorClassName="accent-primary" />
        ) : (
          <Text className="text-muted-foreground">{t('recentActivityEmpty')}</Text>
        )
      ) : (
        recent.map(({ r, schema }) => {
          const mine = r.user_id === userId;
          const userName = r.user.display_name || r.user.email;
          return (
            <ItemCard
              key={r.ID}
              title={r.item.name}
              accessibilityLabel={`${r.item.name}, ${mine ? t('yourRating') : t('sharedByUser', { userName })}, ${formatGrade(r.grade, i18n.language)}`}
              subtitle={mine ? undefined : t('sharedByUser', { userName })}
              thumb={
                <View className="size-12 items-center justify-center">
                  <TypeIcon icon={schema?.icon} color={schema?.color} size={24} tile />
                </View>
              }
              aside={
                <RatingBadge
                  variant={mine ? 'personal' : 'recommendation'}
                  value={formatGrade(r.grade, i18n.language)}
                />
              }
              onPress={() =>
                router.push({
                  pathname: '/items/[itemType]/[itemId]',
                  params: { itemType: schema?.name ?? '', itemId: String(r.item_id) },
                })
              }
            />
          );
        })
      )}
    </View>
  );
}

/** Privacy summary and the "rate something new" shortcut: the right rail of the desktop layout, stacked on phones. */
function Rail() {
  const { t } = useTranslation();
  const router = useRouter();
  const { ratings, userId } = useViewerRatings();
  const summary = privacySummary(ratings, userId);
  return (
    <View className="gap-3">
      <Card onPress={() => router.push('/privacy')}>
        <View className="flex-row items-center gap-4">
          <Icon as={ShieldCheck} className="text-primary" />
          <View className="flex-1">
            <Text className="font-semibold">{t('yourSharingActivity')}</Text>
            <Text className="text-muted-foreground text-sm">
              {t('sharedRatingsCount', { count: summary.sharedRatings })}
            </Text>
            <Text className="text-muted-foreground text-sm">
              {t('recipientsCount', { count: summary.recipients })}
            </Text>
          </View>
          <Icon as={ChevronRight} className="text-muted-foreground" />
        </View>
      </Card>
      <Button variant="secondary" onPress={() => router.navigate('/browse')}>
        <Icon as={Star} className="text-secondary-foreground size-4" />
        <Text>{t('rateSomethingNew')}</Text>
      </Button>
    </View>
  );
}

export default function Home() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const { data, error, isError, refetch } = $api.useQuery(
    'get',
    '/api/schemas',
    {},
    { staleTime: 5 * MINUTE },
  );
  const me = $api.useQuery('get', '/api/user/me');
  const schemas = data ? activeSchemas(data.schemas) : undefined;
  const errorCause = cause(t, error);
  const name = me.data?.display_name || me.data?.email?.split('@')[0];

  // Pull-to-refresh bypasses the schema cache and reloads the counts and the viewer ratings (HOME-07, CACHE-01).
  async function refresh() {
    setRefreshing(true);
    await Promise.all([
      refetch(),
      queryClient.invalidateQueries({ queryKey: STATS_KEY }),
      queryClient.invalidateQueries({ queryKey: VIEWER_RATINGS_KEY }),
    ]);
    setRefreshing(false);
  }

  return (
    <Screen edges={['top', 'left', 'right']}>
      <ScrollView
        testID="home-scroll"
        contentContainerClassName="grow gap-6 pb-6"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      >
        {name ? (
          <Text variant="h3" role="heading" className="text-3xl">
            {t('greetingName', { name })}
          </Text>
        ) : null}
        <View className="gap-3">
          <Text variant="h4" role="heading" className="text-primary">
            {t('yourPreferenceLists')}
          </Text>
          {schemas?.map((s) => (
            <TypeTile key={s.name} schema={s} />
          ))}
          {schemas?.length === 0 && (
            <View accessible accessibilityState={{ disabled: true }} className="opacity-60">
              <Card>
                <View className="flex-row items-center gap-4">
                  <Icon as={Lock} className="text-muted-foreground size-7" />
                  <View className="flex-1">
                    <Text variant="large">{t('moreCategoriesTitle')}</Text>
                    <Text className="text-muted-foreground">{t('moreCategoriesSubtitle')}</Text>
                  </View>
                </View>
              </Card>
            </View>
          )}
          {!schemas && isError && (
            <StatePanel
              error
              icon={CircleAlert}
              title={t('failedToLoadItemTypes')}
              body={errorCause}
              action={
                <Button onPress={() => refetch()}>
                  <Text>{t('retry')}</Text>
                </Button>
              }
            />
          )}
          {!schemas && !isError && (
            <ActivityIndicator testID="home-spinner" size="large" colorClassName="accent-primary" />
          )}
        </View>
        {schemas && schemas.length > 0 ? <RecentActivity schemas={schemas} /> : null}
        {schemas ? <Rail /> : null}
      </ScrollView>
    </Screen>
  );
}
