import { typeName } from '@alacarte/domain';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import { ItemDetail } from '../../../components/item-detail';
import { NotFound } from '../../../components/not-found';
import { Screen } from '../../../components/screen';
import { StatePanel } from '../../../components/state-panel';
import { $api } from '../../../lib/api';
import { STALE_TIME } from '../../../lib/items';
import { useViewerRatings } from '../../../lib/ratings';
import { cause } from '../../../lib/request-error';
import { useItem } from '../../../lib/use-item';
import { spacing, useTheme } from '../../../theme';

function Detail({ type, id }: { type: string; id: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const schemas = $api.useQuery('get', '/api/schemas', {}, { staleTime: STALE_TIME });
  const item = useItem(type, id);
  // The viewer's ratings: own and shared with them (DET-01), same query as the lists.
  const { user: meQuery, query: ratings } = useViewerRatings();
  const me = meQuery.data;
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
      <StatePanel
        error
        icon="error-outline"
        title={t('failedToLoadItem')}
        message={cause(t, schemas.error, item.error, meQuery.error, ratings.error)}
        action={{
          label: t('retry'),
          onPress: () => {
            schemas.refetch();
            item.refetch();
            meQuery.refetch();
            if (me) ratings.refetch();
          },
        }}
      />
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
      <StatePanel
        icon="search-off"
        title={t('itemNotFound')}
        action={{
          label: t('goBack'),
          onPress: () =>
            router.canGoBack()
              ? router.back()
              : router.replace({ pathname: '/items/[itemType]', params: { itemType: type } }),
        }}
      />
    );
  } else {
    body = <ItemDetail item={item.data} schema={schema} myId={me.ID} ratings={ratings.data} />;
  }

  return (
    <Screen fullBleed>
      <Stack.Screen
        options={{
          title: schema
            ? typeName(schema.name, schema.display_name, t)
            : schemas.data
              ? ''
              : t('loading'),
        }}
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
