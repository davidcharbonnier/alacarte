import { failureKey, localized } from '@alacarte/domain';
import { useTranslation } from 'react-i18next';
import { RatingContext, RatingForm } from '../components/rating-form';
import { Screen } from '../components/screen';
import { LoadError, NotFoundPanel, Spinner } from '../components/status';
import { type ItemError, useItem } from '../lib/items';
import { useBack } from '../lib/navigation';
import { RatingError, useRatingMutations } from '../lib/ratings';
import { useSchemas } from '../lib/schemas';
import { notify } from '../lib/toast';

/** RATE-03..06: create a rating for an item of `itemType`. */
export function RatingCreatePage({ itemType, itemId }: { itemType: string; itemId: string }) {
  const { t, i18n } = useTranslation();
  const id = Number(itemId);
  const parent = { to: '/items/$itemType/$itemId', params: { itemType, itemId } } as const;
  const goBack = useBack(parent);
  const schemas = useSchemas();
  const item = useItem(itemType, id);
  const { create } = useRatingMutations();
  const schema = schemas.data?.schemas?.find((s) => s.name === itemType);
  const status = (item.error as Partial<ItemError> | null)?.status;

  let body: React.ReactNode;
  if (status === 404 || (!!schemas.data && !schema?.is_active)) {
    // RATE-06
    body = <NotFoundPanel message={t('itemNotFound')} onBack={goBack} />;
  } else if ((schemas.isError && !schemas.data) || (item.isError && !item.data)) {
    body = (
      <LoadError
        message={t('failedToLoadItem')}
        onRetry={() => {
          schemas.refetch();
          item.refetch();
        }}
      />
    );
  } else if (!schema || !item.data) {
    body = <Spinner />;
  } else {
    body = (
      <div className="flex flex-col gap-4">
        <RatingContext
          schema={schema}
          name={item.data.name}
          subtitle={localized(schema.display_name, i18n.language)}
        />
        <RatingForm
          initial={{ grade: 0, note: '' }}
          busy={create.isPending}
          saveLabel={t('saveRating')}
          onCancel={goBack}
          onSave={async ({ grade, note }) => {
            try {
              await create.mutateAsync({ grade, note, item_id: id });
            } catch (e) {
              // Issue #179: the duplicate 400 body is SQL, never shown; the form stays open.
              notify.error(
                t(
                  e instanceof RatingError && e.duplicate
                    ? 'ratingAlreadyExists'
                    : failureKey(e, 'couldNotSaveRating'),
                ),
              );
              return;
            }
            notify.success(t('ratingCreated'));
            goBack();
          }}
        />
      </div>
    );
  }
  return (
    <Screen
      title={item.data ? t('rateItemName', { itemName: item.data.name }) : t('addRating')}
      back={parent}
    >
      {body}
    </Screen>
  );
}
