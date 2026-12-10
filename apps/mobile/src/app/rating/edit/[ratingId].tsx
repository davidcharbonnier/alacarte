import { Button } from '@alacarte/ui-native/components/button';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Text } from '@alacarte/ui-native/components/text';
import { useLocalSearchParams, useRouter } from 'expo-router';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import SearchX from 'lucide-react-native/icons/search-x';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import { NotFound } from '../../../components/not-found';
import { RatingContext, RatingForm } from '../../../components/rating-form';
import { Screen } from '../../../components/screen';
import { useToast } from '../../../components/toast';
import { $api } from '../../../lib/api';
import { STALE_TIME } from '../../../lib/items';
import { formatGrade, useRatingMutations, useViewerRatings } from '../../../lib/ratings';
import { cause, failureMessage } from '../../../lib/request-error';

function EditForm({ id }: { id: number }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const { update } = useRatingMutations();
  const { userId, ratings, user, query } = useViewerRatings();
  const schemas = $api.useQuery('get', '/api/schemas', {}, { staleTime: STALE_TIME });

  if (
    (user.isError && !user.data) ||
    (query.isError && !query.data) ||
    (schemas.isError && !schemas.data)
  ) {
    return (
      <Screen>
        <StatePanel
          error
          icon={CircleAlert}
          title={t('failedToLoadItem')}
          body={cause(t, user.error, query.error, schemas.error)}
          action={
            <Button
              onPress={() => {
                user.refetch();
                query.refetch();
                schemas.refetch();
              }}
            >
              <Text>{t('retry')}</Text>
            </Button>
          }
        />
      </Screen>
    );
  }
  if (!user.data || !query.data || !schemas.data) {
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
  // RATE-07: the rating comes from the viewer list; a shared one is not the user's to edit.
  const rating = ratings.find((r) => r.ID === id);
  const schema = schemas.data.schemas?.find((s) => s.id === rating?.item.schema_id);
  const problem = !rating
    ? 'ratingNotFoundOrNoPermission'
    : rating.user_id !== userId
      ? 'noPermissionToEdit'
      : null;
  // NAV-06: pop, else the item detail (the hub when the rating or its type is unknown).
  const goBack = () =>
    router.canGoBack()
      ? router.back()
      : router.replace(
          rating && schema
            ? {
                pathname: '/items/[itemType]/[itemId]',
                params: { itemType: schema.name, itemId: String(rating.item_id) },
              }
            : '/home',
        );
  if (problem || !rating || !schema) {
    return (
      <Screen>
        <StatePanel
          icon={SearchX}
          title={t(problem ?? 'itemNotFound')}
          action={
            <Button onPress={goBack}>
              <Text>{t('goBack')}</Text>
            </Button>
          }
        />
      </Screen>
    );
  }
  const name = rating.item.name || `${t('item')} #${rating.item_id}`;
  const original = formatGrade(rating.grade, i18n.language);
  return (
    <RatingForm
      edit
      title={t('editRatingForItem', { itemName: name })}
      context={
        <RatingContext
          schema={schema}
          name={name}
          caption={t('editingRatingFor')}
          subtitle={t('originalRating', { rating: original })}
        />
      }
      initial={{ grade: rating.grade, note: rating.note }}
      busy={update.isPending}
      saveLabel={t('saveChanges')}
      onCancel={goBack}
      onSave={async ({ grade, note }) => {
        try {
          await update.mutateAsync({ id, grade, note, item_id: rating.item_id });
        } catch (e) {
          toast.error(failureMessage(t, e, 'couldNotUpdateRating'));
          return;
        }
        toast.success(t('ratingUpdated'));
        goBack();
      }}
    />
  );
}

/** Edit a rating (section 13, RATE-07..09). Item name and type come from the rating's `item` (D-05, #116). */
export default function EditRating() {
  const { ratingId } = useLocalSearchParams<{ ratingId: string }>();
  return /^\d+$/.test(ratingId) ? <EditForm id={Number(ratingId)} /> : <NotFound />; // NAV-04
}
