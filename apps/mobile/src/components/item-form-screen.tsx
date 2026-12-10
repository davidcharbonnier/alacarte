import { Button } from '@alacarte/ui-native/components/button';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Text } from '@alacarte/ui-native/components/text';
import { useRouter } from 'expo-router';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import SearchX from 'lucide-react-native/icons/search-x';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import { $api } from '../lib/api';
import { STALE_TIME } from '../lib/items';
import { cause } from '../lib/request-error';
import { useItem } from '../lib/use-item';
import { ItemForm } from './item-form';
import { Screen } from './screen';

/** Create (no `id`) or edit screen of an item: loads schemas (and the item and viewer on edit), then renders the form (section 11). */
export function ItemFormScreen({ type, id }: { type: string; id?: number }) {
  const { t } = useTranslation();
  const router = useRouter();
  const editing = id !== undefined;
  const item = useItem(type, id ?? 0, editing);
  const schemas = $api.useQuery('get', '/api/schemas', {}, { staleTime: STALE_TIME });
  const me = $api.useQuery('get', '/api/user/me', {}, { enabled: editing });
  const schema = schemas.data?.schemas?.find((s) => s.name === type);

  const failed =
    (schemas.isError && !schemas.data) ||
    (editing && ((item.isError && item.data === undefined) || (me.isError && !me.data)));
  const loading = !schemas.data || (editing && (item.data === undefined || !me.data));

  const goBack = () =>
    router.canGoBack()
      ? router.back()
      : router.replace({ pathname: '/items/[itemType]', params: { itemType: type } });

  let body: React.ReactNode;
  if (failed) {
    body = (
      <>
        <StatePanel
          error
          icon={CircleAlert}
          title={t('failedToLoadItem')}
          body={cause(t, schemas.error, item.error, me.error)}
          action={
            <Button
              onPress={() => {
                schemas.refetch();
                if (editing) {
                  item.refetch();
                  me.refetch();
                }
              }}
            >
              <Text>{t('retry')}</Text>
            </Button>
          }
        />
        <Button variant="ghost" onPress={goBack}>
          <Text>{t('goBack')}</Text>
        </Button>
      </>
    );
  } else if (loading) {
    body = (
      <ActivityIndicator
        testID="form-spinner"
        size="large"
        colorClassName="accent-primary"
        className="p-3"
      />
    );
  } else if (!schema?.is_active || (editing && (!item.data || item.data.user_id !== me.data?.ID))) {
    // D-05, D-09: unknown or inactive type, missing item, or not the owner.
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
    body = <ItemForm schema={schema} item={editing ? (item.data ?? undefined) : undefined} />;
  }
  return <Screen>{body}</Screen>;
}
