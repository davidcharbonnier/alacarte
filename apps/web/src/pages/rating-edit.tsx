import { failureKey } from '@alacarte/domain';
import type { NavigateOptions } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { RatingContext, RatingForm } from '../components/rating-form';
import { Screen } from '../components/screen';
import { LoadError, NotFoundPanel, Spinner } from '../components/status';
import { $api } from '../lib/api';
import { useBack } from '../lib/navigation';
import { formatGrade, useRatingMutations, useViewerRatings } from '../lib/ratings';
import { useSchemas } from '../lib/schemas';
import { notify } from '../lib/toast';

/** RATE-07..09: edit a rating. Item name and type come from the rating's `item` (D-05, #116), not the route. */
export function RatingEditPage({ ratingId }: { ratingId: string }) {
  const { t, i18n } = useTranslation();
  const id = Number(ratingId);
  const schemas = useSchemas();
  const me = $api.useQuery('get', '/api/user/me');
  const viewer = useViewerRatings();
  const { update } = useRatingMutations();
  // RATE-07: the rating comes from the viewer list; a shared one is not the user's to edit.
  const rating = viewer.data?.find((r) => r.ID === id);
  const schema = schemas.data?.schemas?.find((s) => s.id === rating?.item.schema_id);
  const parent: NavigateOptions =
    rating && schema
      ? {
          to: '/items/$itemType/$itemId',
          params: { itemType: schema.name, itemId: String(rating.item_id) },
        }
      : { to: '/home' };
  const goBack = useBack(parent);
  const name = rating && (rating.item.name || `${t('item')} #${rating.item_id}`);

  let body: React.ReactNode;
  if (
    (schemas.isError && !schemas.data) ||
    (me.isError && !me.data) ||
    (viewer.isError && !viewer.data)
  ) {
    body = (
      <LoadError
        message={t('failedToLoadItem')}
        onRetry={() => {
          schemas.refetch();
          me.refetch();
          viewer.refetch();
        }}
      />
    );
  } else if (!schemas.data || !me.data || !viewer.data) {
    body = <Spinner />;
  } else if (!rating || rating.user_id !== me.data.ID || !schema || !name) {
    const problem = !rating
      ? 'ratingNotFoundOrNoPermission'
      : rating.user_id !== me.data.ID
        ? 'noPermissionToEdit'
        : 'itemNotFound';
    body = <NotFoundPanel message={t(problem)} onBack={goBack} />;
  } else {
    body = (
      <div className="flex flex-col gap-4">
        <RatingContext
          schema={schema}
          name={name}
          caption={t('editingRatingFor')}
          subtitle={t('originalRating', { rating: formatGrade(i18n.language, rating.grade) })}
        />
        <RatingForm
          edit
          initial={{ grade: rating.grade, note: rating.note }}
          busy={update.isPending}
          saveLabel={t('saveChanges')}
          onCancel={goBack}
          onSave={async ({ grade, note }) => {
            try {
              await update.mutateAsync({ id, grade, note, item_id: rating.item_id });
            } catch (e) {
              notify.error(t(failureKey(e, 'couldNotUpdateRating')));
              return;
            }
            notify.success(t('ratingUpdated'));
            goBack();
          }}
        />
      </div>
    );
  }
  return (
    <Screen
      title={name && schema ? t('editRatingForItem', { itemName: name }) : t('editRating')}
      back={parent}
    >
      {body}
    </Screen>
  );
}
