import type { components } from '@alacarte/api-client';
import {
  failureKey,
  initials,
  type ShareDiff,
  shareDiff,
  shareToast,
  withViewers,
} from '@alacarte/domain';
import { Button } from '@alacarte/ui/components/button';
import { ShareSheet } from '@alacarte/ui/components/share-sheet';
import { Share2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { currentViewers, useShareableUsers, useShareRating } from '../lib/share';
import { notify } from '../lib/toast';

type Rating = components['schemas']['Rating'];

/**
 * SHARE-02..09, D-23: the share button of the my-rating card and its dialog. The sheet stays mounted and
 * opening resets the selection to the rating's viewers. The trigger stays mounted, so Radix
 * returns the focus to it on close. The dialog cannot close while a save runs.
 */
export function ShareRating({
  rating,
  myId,
  label,
  disabled,
}: {
  rating: Rating;
  myId: number;
  /** Accessible name of the button, default `shareRating` (the privacy list names the item). */
  label?: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { mutateAsync, isPending } = useShareRating();

  // Failure keeps the dialog open with the selection; the invalidation recomputes the diff from the server.
  async function save(diff: ShareDiff) {
    try {
      await mutateAsync({ id: rating.ID, item_id: rating.item_id, diff });
    } catch (e) {
      notify.error(t(failureKey(e, 'shareRatingError')));
      return;
    }
    const { key, count } = shareToast(diff);
    notify.success(t(key, { count }));
    setOpen(false);
  }

  return (
    <ShareForm
      rating={rating}
      myId={myId}
      open={open}
      onOpenChange={(next) => !isPending && setOpen(next)}
      trigger={
        <Button
          variant="ghost"
          size="icon"
          disabled={disabled}
          aria-label={label ?? t('shareRating')}
          title={label ?? t('shareRating')}
        >
          <Share2 />
        </Button>
      }
      pending={isPending}
      onSave={save}
      onCancel={() => setOpen(false)}
    />
  );
}

function ShareForm({
  rating,
  myId,
  open,
  onOpenChange,
  trigger,
  pending,
  onSave,
  onCancel,
}: {
  rating: Rating;
  myId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  pending: boolean;
  onSave: (diff: ShareDiff) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const users = useShareableUsers(open);
  // Live, so a partial failure (invalidation) recomputes the diff from the server's state.
  const original = currentViewers(rating, myId);
  const [selected, setSelected] = useState(original);
  const diff = shareDiff(original, selected);
  const changed = diff.share.length + diff.hide.length > 0;
  // SHARE-04: users without an id are skipped. Current viewers missing from the shareable list stay removable.
  const list =
    users.data && withViewers(users.data, rating.viewers ?? [], myId).filter((u) => u.ID);

  return (
    <ShareSheet
      open={open}
      onOpenChange={(next) => {
        // The selection starts from the rating's viewers each time the sheet opens.
        if (next) setSelected(original);
        onOpenChange(next);
      }}
      trigger={trigger}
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
      onRetry={() => users.refetch()}
      selected={selected}
      onToggle={(id) =>
        setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
      }
      pending={pending}
      changed={changed}
      onSave={() => onSave(diff)}
      onCancel={onCancel}
      saveLabel={t(changed ? 'saveChanges' : 'noChanges')}
      cancelLabel={t('cancel')}
      makePrivate={
        original.length > 0
          ? {
              label: t('makePrivate'),
              onSelect: () => setSelected([]),
              disabled: pending || selected.length === 0,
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
