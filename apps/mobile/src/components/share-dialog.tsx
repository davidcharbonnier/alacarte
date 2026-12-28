import type { components } from '@alacarte/api-client';
import { initials, shareDiff, shareToast, withViewers } from '@alacarte/domain';
import { ShareSheet } from '@alacarte/ui-native/components/share-sheet';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cause, failureMessage } from '../lib/request-error';
import { useShareableUsers, useShareRating } from '../lib/share';
import { useToast } from './toast';

type Rating = components['schemas']['Rating'];

/**
 * Share sheet for the viewer's own rating (SHARE-02..09): pre-selects the current viewers, saves
 * the share/hide diff (share first, abort on the first failure, D-23). Mount it when opened: the
 * selection starts from the rating's viewers at that moment.
 */
export function ShareDialog({
  rating,
  myId,
  onClose,
}: {
  rating: Rating;
  myId: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const users = useShareableUsers();
  const insets = useSafeAreaInsets();
  const { mutateAsync, isPending } = useShareRating();
  // Live, so a partial failure (invalidation) recomputes the diff from the server's state.
  const original = (rating.viewers ?? []).map((u) => u.ID).filter((id) => id !== myId);
  const [selected, setSelected] = useState(original);
  const diff = shareDiff(original, selected);
  const changed = diff.share.length + diff.hide.length > 0;

  const toggle = (id: number) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  async function save() {
    try {
      await mutateAsync({ id: rating.ID, item_id: rating.item_id, diff });
    } catch (e) {
      toast.error(failureMessage(t, e, 'shareRatingError'));
      return;
    }
    const { key, count } = shareToast(diff);
    toast.success(t(key, { count }));
    onClose();
  }

  // SHARE-04: users without an id are skipped. Current viewers missing from the shareable list stay removable.
  const list =
    users.data && withViewers(users.data, rating.viewers ?? [], myId).filter((u) => u.ID);
  return (
    <ShareSheet
      open
      // The sheet stays while a save runs.
      onOpenChange={(open) => !open && !isPending && onClose()}
      title={t('shareRatingWith')}
      description={t('selectUsersToShare')}
      closeLabel={t('close')}
      users={list?.map((u) => ({
        id: u.ID,
        name: u.display_name || u.full_name || t('anonymousUser'),
        avatar: u.avatar,
        initials: initials(u),
      }))}
      error={users.isError}
      errorBody={users.isError ? cause(t, users.error) : undefined}
      bottomInset={insets.bottom}
      onRetry={() => users.refetch()}
      selected={selected}
      onToggle={toggle}
      pending={isPending}
      changed={changed}
      onSave={() => void save()}
      onCancel={onClose}
      saveLabel={t(changed ? 'saveChanges' : 'noChanges')}
      cancelLabel={t('cancel')}
      makePrivate={
        original.length > 0
          ? {
              label: t('makePrivate'),
              onSelect: () => setSelected([]),
              disabled: isPending || selected.length === 0,
            }
          : undefined
      }
      labels={{
        loading: t('loadingUsers'),
        loadError: t('failedToLoadUsers'),
        retry: t('tryAgain'),
        empty: t('noUsersAvailable'),
      }}
    />
  );
}
