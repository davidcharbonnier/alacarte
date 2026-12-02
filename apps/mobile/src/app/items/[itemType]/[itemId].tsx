import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button } from '../../../components/button';
import { Icon } from '../../../components/icon';
import { ItemDetail } from '../../../components/item-detail';
import { NotFound } from '../../../components/not-found';
import { Screen } from '../../../components/screen';
import { $api } from '../../../lib/api';
import { STALE_TIME } from '../../../lib/items';
import { useItem } from '../../../lib/use-item';
import { spacing, useTheme } from '../../../theme';

const panel = {
  alignItems: 'center',
  gap: spacing.md,
  padding: spacing.md,
  paddingTop: spacing.xl,
} as const;

function Detail({ type, id }: { type: string; id: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const schemas = $api.useQuery('get', '/api/schemas', {}, { staleTime: STALE_TIME });
  const item = useItem(type, id);
  const meQuery = $api.useQuery('get', '/api/user/me');
  const me = meQuery.data;
  // The viewer's ratings: own and shared with them (DET-01).
  const ratings = $api.useQuery(
    'get',
    '/api/rating/viewer/{id}',
    { params: { path: { id: me?.ID ?? 0 } } },
    { enabled: !!me, staleTime: STALE_TIME },
  );
  const schema = schemas.data?.schemas?.find((s) => s.name === type);

  let body: React.ReactNode;
  // A failed background refetch keeps the cached page (only a failure with no data is an error).
  const failed =
    (schemas.isError && !schemas.data) ||
    (item.isError && item.data === undefined) ||
    (meQuery.isError && !me) ||
    (ratings.isError && !ratings.data);
  if (failed) {
    body = (
      <View style={panel}>
        <Icon name="error-outline" size={64} color={theme.destructive} />
        <Text style={{ color: theme.foreground }}>{t('failedToLoadItem')}</Text>
        <Button
          label={t('retry')}
          onPress={() => {
            schemas.refetch();
            item.refetch();
            meQuery.refetch();
            if (me) ratings.refetch();
          }}
        />
      </View>
    );
  } else if (!schemas.data || item.data === undefined || !me || !ratings.data) {
    body = (
      <ActivityIndicator
        testID="item-spinner"
        size="large"
        color={theme.primary}
        style={{ padding: spacing.md }}
      />
    );
  } else if (!schema || item.data === null) {
    // DET-01, DET-11, D-05: unknown or inactive type (the API hides it) or a missing item.
    body = (
      <View style={panel}>
        <Icon name="search-off" size={64} color={theme.mutedForeground} />
        <Text style={{ color: theme.foreground, fontSize: 18, fontWeight: '600' }}>
          {t('itemNotFound')}
        </Text>
        <Button
          label={t('goBack')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
        />
      </View>
    );
  } else {
    body = <ItemDetail item={item.data} schema={schema} myId={me.ID} ratings={ratings.data} />;
  }

  return (
    <Screen fullBleed>
      <Stack.Screen
        options={{ title: schema?.display_name ?? (schemas.data ? '' : t('loading')) }}
      />
      {body}
    </Screen>
  );
}

/** Item detail (section 10). */
export default function ItemDetailScreen() {
  const { itemType, itemId } = useLocalSearchParams<{ itemType: string; itemId: string }>();
  return /^\d+$/.test(itemId) ? <Detail type={itemType} id={Number(itemId)} /> : <NotFound />; // NAV-04
}
