import { typeName } from '@alacarte/domain';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Button } from '../components/button';
import { Card } from '../components/card';
import { Icon } from '../components/icon';
import { Screen } from '../components/screen';
import { $api } from '../lib/api';
import { materialIconName } from '../lib/icons';
import { STATS_KEY, VIEWER_RATINGS_KEY } from '../lib/items';
import { cause } from '../lib/request-error';
import { activeSchemas, type SchemaSummary, schemaColor } from '../lib/schemas';
import { radii, spacing, useTheme } from '../theme';

const MINUTE = 60 * 1000;
// Type counts are refetched on every hub visit and after mutations (HOME-03, D-27).

// Missing stats (loading or failed) show 0 (HOME-03).
function TypeCard({ schema }: { schema: SchemaSummary }) {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const { data } = $api.useQuery('get', '/api/stats/type/{type}', {
    params: { path: { type: schema.name } },
  });
  const color = schemaColor(schema.color);
  return (
    <Card
      onPress={() =>
        router.replace({ pathname: '/items/[itemType]', params: { itemType: schema.name } })
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: radii.xl,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: `${color.slice(0, 7)}1a`,
          }}
        >
          <Icon name={materialIconName(schema.icon)} size={28} color={color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.foreground, fontSize: 18, fontWeight: '600' }}>
            {typeName(schema.name, schema.display_name, t)}
          </Text>
          <Text style={{ color: theme.mutedForeground }}>
            {t('itemsAvailable', { count: data?.total_items ?? 0 })}
          </Text>
          <Text style={{ color, fontWeight: '500' }}>
            {t('inYourList', { count: data?.user_rated_count ?? 0 })}
          </Text>
        </View>
        <Icon name="chevron-right" color={theme.mutedForeground} />
      </View>
    </Card>
  );
}

export default function Home() {
  const { t } = useTranslation();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const { data, error, isError, refetch } = $api.useQuery(
    'get',
    '/api/schemas',
    {},
    { staleTime: 5 * MINUTE },
  );
  const schemas = data ? activeSchemas(data.schemas) : undefined;
  const errorCause = cause(t, error);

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
    <Screen>
      <ScrollView
        testID="home-scroll"
        contentContainerStyle={{ flexGrow: 1, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      >
        <Text
          accessibilityRole="header"
          style={{ color: theme.foreground, fontSize: 24, fontWeight: '600' }}
        >
          {t('yourPreferenceLists')}
        </Text>
        {schemas?.map((s) => (
          <TypeCard key={s.name} schema={s} />
        ))}
        {schemas?.length === 0 && (
          <View accessible accessibilityState={{ disabled: true }} style={{ opacity: 0.5 }}>
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Icon name="lock" size={28} color={theme.mutedForeground} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.foreground, fontSize: 18, fontWeight: '600' }}>
                    {t('moreCategoriesTitle')}
                  </Text>
                  <Text style={{ color: theme.mutedForeground }}>
                    {t('moreCategoriesSubtitle')}
                  </Text>
                </View>
              </View>
            </Card>
          </View>
        )}
        {!schemas && isError && (
          <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.xl }}>
            <Icon name="error-outline" size={64} color={theme.destructive} />
            <Text style={{ color: theme.foreground }}>{t('failedToLoadItemTypes')}</Text>
            {errorCause && <Text style={{ color: theme.mutedForeground }}>{errorCause}</Text>}
            <Button label={t('retry')} onPress={() => refetch()} />
          </View>
        )}
        {!schemas && !isError && (
          <ActivityIndicator testID="home-spinner" size="large" color={theme.primary} />
        )}
      </ScrollView>
    </Screen>
  );
}
