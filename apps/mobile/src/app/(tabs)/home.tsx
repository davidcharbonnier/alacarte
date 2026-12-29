import { localized, privacySummary } from '@alacarte/domain';
import { Button } from '@alacarte/ui-native/components/button';
import { Icon } from '@alacarte/ui-native/components/icon';
import { ItemCard } from '@alacarte/ui-native/components/item-card';
import { RatingBadge } from '@alacarte/ui-native/components/rating-badge';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Text } from '@alacarte/ui-native/components/text';
import { TypeIcon, typeColor } from '@alacarte/ui-native/components/type-icon';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Lock from 'lucide-react-native/icons/lock';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import Star from 'lucide-react-native/icons/star';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { useUniwind } from 'uniwind';
import { Card } from '../../components/card';
import { Screen } from '../../components/screen';
import { $api } from '../../lib/api';
import { rememberTab, STATS_KEY, VIEWER_RATINGS_KEY } from '../../lib/items';
import { formatGrade, useViewerRatings } from '../../lib/ratings';
import { cause } from '../../lib/request-error';
import { activeSchemas, type SchemaSummary } from '../../lib/schemas';

const MINUTE = 60 * 1000;
const RECENT = 10;
// Type counts are refetched on every hub visit and after mutations (HOME-03, D-27).

// Missing stats (loading or failed) show 0 (HOME-03). Opens My list, or All when nothing is rated yet.
function TypeTile({ schema }: { schema: SchemaSummary }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { theme } = useUniwind();
  const { data } = $api.useQuery('get', '/api/stats/type/{type}', {
    params: { path: { type: schema.name } },
  });
  const rated = data?.user_rated_count ?? 0;
  const total = data?.total_items ?? 0;
  const color = typeColor(schema.color, theme === 'dark' ? 'dark' : 'light');
  return (
    <Card
      onPress={() => {
        rememberTab(schema.name, rated > 0 ? 'mine' : 'all');
        router.replace({ pathname: '/items/[itemType]', params: { itemType: schema.name } });
      }}
    >
      <View className="gap-3">
        <View className="flex-row items-center gap-4">
          <TypeIcon icon={schema.icon} color={schema.color} size={24} tile />
          <Text variant="large" className="flex-1">
            {localized(schema.display_name, i18n.language)}
          </Text>
          <Icon as={ChevronRight} className="text-muted-foreground" />
        </View>
        <View>
          <Text className="mb-2 text-sm font-medium" style={{ color }}>
            {t('ratedOfTotal', { rated, total })}
          </Text>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            className="bg-muted h-1.5 overflow-hidden rounded-full"
            style={color ? { backgroundColor: `${color}26` } : undefined}
          >
            <View
              className="bg-primary h-full rounded-full"
              style={{
                width: `${total ? Math.min(100, (rated / total) * 100) : 0}%`,
                backgroundColor: color,
              }}
            />
          </View>
        </View>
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
      <View className="flex-row items-center justify-between gap-3">
        <Text variant="h4" role="heading" className="text-primary flex-1">
          {t('recentActivity')}
        </Text>
        {/* My list holds own ratings only, so there is nothing more to see without one. */}
        {ratings.some((r) => r.user_id === userId) && (
          <Button variant="ghost" onPress={() => router.push('/my-list')}>
            <Text className="text-primary">{t('seeAllMyList')}</Text>
          </Button>
        )}
      </View>
      {isError && recent.length === 0 ? (
        <StatePanel
          error
          illustration="error"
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
              name={r.item.name}
              accessibilityLabel={`${r.item.name}, ${mine ? t('yourRating') : t('sharedByUser', { userName })}, ${formatGrade(r.grade, i18n.language)}`}
              subtitle={mine ? undefined : t('sharedByUser', { userName })}
              icon={schema?.icon}
              color={schema?.color}
              aside={
                <RatingBadge
                  variant={mine ? 'personal' : 'recommendation'}
                  label={mine ? t('yourRating') : t('sharedRatings')}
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

/** Privacy summary, last on the page. */
function PrivacyCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const { ratings, userId } = useViewerRatings();
  const summary = privacySummary(ratings, userId);
  return (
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
  );
}

export default function Home() {
  const { t } = useTranslation();
  const router = useRouter();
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
        showsVerticalScrollIndicator={false}
        testID="home-scroll"
        contentContainerClassName="grow gap-6 pb-6"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      >
        {name ? (
          <Text variant="h3" role="heading" className="text-3xl">
            {t('greetingName', { name })}
          </Text>
        ) : null}
        {schemas && schemas.length > 0 ? (
          <Button onPress={() => router.navigate('/browse')}>
            <Icon as={Star} className="text-primary-foreground size-4" />
            <Text>{t('rateSomethingNew')}</Text>
          </Button>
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
              illustration="error"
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
        {schemas ? <PrivacyCard /> : null}
      </ScrollView>
    </Screen>
  );
}
