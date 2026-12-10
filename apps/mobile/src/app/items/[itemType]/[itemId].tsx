import { typeName } from '@alacarte/domain';
import { Button } from '@alacarte/ui-native/components/button';
import { PageHeader } from '@alacarte/ui-native/components/page-header';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Text } from '@alacarte/ui-native/components/text';
import { useLocalSearchParams, useRouter } from 'expo-router';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import SearchX from 'lucide-react-native/icons/search-x';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import { ItemDetail } from '../../../components/item-detail';
import { NotFound } from '../../../components/not-found';
import { Screen } from '../../../components/screen';
import { $api } from '../../../lib/api';
import { STALE_TIME } from '../../../lib/items';
import { useViewerRatings } from '../../../lib/ratings';
import { cause } from '../../../lib/request-error';
import { useItem } from '../../../lib/use-item';

function Detail({ type, id }: { type: string; id: number }) {
  const { t } = useTranslation();
  const router = useRouter();
  const schemas = $api.useQuery('get', '/api/schemas', {}, { staleTime: STALE_TIME });
  const item = useItem(type, id);
  // The viewer's ratings: own and shared with them (DET-01), same query as the lists.
  const { user: meQuery, query: ratings } = useViewerRatings();
  const me = meQuery.data;
  const schema = schemas.data?.schemas?.find((s) => s.name === type);
  const goBack = () =>
    router.canGoBack()
      ? router.back()
      : router.replace({ pathname: '/items/[itemType]', params: { itemType: type } });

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
        icon={CircleAlert}
        title={t('failedToLoadItem')}
        body={cause(t, schemas.error, item.error, meQuery.error, ratings.error)}
        action={
          <Button
            onPress={() => {
              schemas.refetch();
              item.refetch();
              meQuery.refetch();
              if (me) ratings.refetch();
            }}
          >
            <Text>{t('retry')}</Text>
          </Button>
        }
      />
    );
  } else if (!schemas.data || item.data === undefined || !me || !ratings.data) {
    body = (
      <ActivityIndicator
        testID="item-spinner"
        size="large"
        colorClassName="accent-primary"
        className="p-4"
      />
    );
  } else if (!schema || item.data === null) {
    // DET-01, DET-11, D-05: unknown or inactive type (the API hides it) or a missing item.
    body = (
      <StatePanel
        icon={SearchX}
        title={t('itemNotFound')}
        action={
          <Button onPress={goBack}>
            <Text>{t('goBack')}</Text>
          </Button>
        }
      />
    );
  } else {
    body = <ItemDetail item={item.data} schema={schema} myId={me.ID} ratings={ratings.data} />;
  }

  return (
    <Screen fullBleed>
      <PageHeader
        className="px-2"
        onBack={goBack}
        backLabel={t('back')}
        title={
          schema ? typeName(schema.name, schema.display_name, t) : schemas.data ? '' : t('loading')
        }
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
