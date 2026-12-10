import { typeName } from '@alacarte/domain';
import { Button } from '@alacarte/ui-native/components/button';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Text } from '@alacarte/ui-native/components/text';
import { useLocalSearchParams, useRouter } from 'expo-router';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import SearchX from 'lucide-react-native/icons/search-x';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import { NotFound } from '../../../../components/not-found';
import { RatingContext, RatingForm } from '../../../../components/rating-form';
import { Screen } from '../../../../components/screen';
import { useToast } from '../../../../components/toast';
import { $api } from '../../../../lib/api';
import { STALE_TIME } from '../../../../lib/items';
import { RatingError, useRatingMutations } from '../../../../lib/ratings';
import { cause, failureMessage } from '../../../../lib/request-error';
import { useItem } from '../../../../lib/use-item';

function CreateForm({ type, id }: { type: string; id: number }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const { create } = useRatingMutations();
  const schemas = $api.useQuery('get', '/api/schemas', {}, { staleTime: STALE_TIME });
  const item = useItem(type, id);
  const schema = schemas.data?.schemas?.find((s) => s.name === type);
  const goBack = () =>
    router.canGoBack()
      ? router.back()
      : router.replace({
          pathname: '/items/[itemType]/[itemId]',
          params: { itemType: type, itemId: String(id) },
        });

  if ((schemas.isError && !schemas.data) || (item.isError && item.data === undefined)) {
    return (
      <Screen>
        <StatePanel
          error
          icon={CircleAlert}
          title={t('failedToLoadItem')}
          body={cause(t, schemas.error, item.error)}
          action={
            <Button
              onPress={() => {
                schemas.refetch();
                item.refetch();
              }}
            >
              <Text>{t('retry')}</Text>
            </Button>
          }
        />
      </Screen>
    );
  }
  if (!schemas.data || item.data === undefined) {
    return (
      <Screen>
        <ActivityIndicator
          testID="rating-spinner"
          size="large"
          colorClassName="accent-primary"
          className="p-3"
        />
      </Screen>
    );
  }
  if (!schema || item.data === null) {
    // RATE-06
    return (
      <Screen>
        <StatePanel
          icon={SearchX}
          title={t('itemNotFound')}
          action={
            <Button onPress={goBack}>
              <Text>{t('goBack')}</Text>
            </Button>
          }
        />
      </Screen>
    );
  }
  const name = item.data.name;
  return (
    <RatingForm
      title={t('rateItemName', { itemName: name })}
      context={
        <RatingContext
          schema={schema}
          name={name}
          subtitle={typeName(schema.name, schema.display_name, t)}
        />
      }
      initial={{ grade: 0, note: '' }}
      busy={create.isPending}
      saveLabel={t('saveRating')}
      onCancel={goBack}
      onSave={async ({ grade, note }) => {
        try {
          await create.mutateAsync({ grade, note, item_id: id });
        } catch (e) {
          toast.error(
            e instanceof RatingError && e.duplicate
              ? t('ratingAlreadyExists')
              : failureMessage(t, e, 'couldNotSaveRating'),
          );
          return;
        }
        toast.success(t('ratingCreated'));
        goBack();
      }}
    />
  );
}

/** Create a rating (section 13, RATE-03..06). */
export default function CreateRating() {
  const { itemType, itemId } = useLocalSearchParams<{ itemType: string; itemId: string }>();
  return /^\d+$/.test(itemId) ? <CreateForm type={itemType} id={Number(itemId)} /> : <NotFound />; // NAV-04
}
