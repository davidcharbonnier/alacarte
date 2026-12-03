import type { components } from '@alacarte/api-client';
import {
  failureKey,
  initials,
  type ShareDiff,
  shareDiff,
  shareToast,
  withViewers,
} from '@alacarte/domain';
import { Avatar, AvatarFallback, AvatarImage } from '@alacarte/ui/components/avatar';
import { Button } from '@alacarte/ui/components/button';
import { Checkbox } from '@alacarte/ui/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@alacarte/ui/components/dialog';
import { CircleAlert, Share2, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { currentViewers, useShareableUsers, useShareRating } from '../lib/share';
import { notify } from '../lib/toast';
import { Spinner, StatePanel } from './status';

type Rating = components['schemas']['Rating'];

/**
 * SHARE-02..09, D-23: the share button of the my-rating card and its dialog. The body mounts on open,
 * so the selection starts from the rating's viewers at that moment. The trigger stays mounted, so
 * Radix returns the focus to it on close. The dialog cannot close while a save runs.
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
    <Dialog open={open} onOpenChange={(next) => !isPending && setOpen(next)}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          disabled={disabled}
          aria-label={label ?? t('shareRating')}
          title={label ?? t('shareRating')}
        >
          <Share2 />
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={t('close')}>
        <ShareForm
          rating={rating}
          myId={myId}
          pending={isPending}
          onSave={save}
          onCancel={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function ShareForm({
  rating,
  myId,
  pending,
  onSave,
  onCancel,
}: {
  rating: Rating;
  myId: number;
  pending: boolean;
  onSave: (diff: ShareDiff) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const users = useShareableUsers();
  // Live, so a partial failure (invalidation) recomputes the diff from the server's state.
  const original = currentViewers(rating, myId);
  const [selected, setSelected] = useState(original);
  const diff = shareDiff(original, selected);
  const changed = diff.share.length + diff.hide.length > 0;
  // SHARE-04: users without an id are skipped. Current viewers missing from the shareable list stay removable.
  const list =
    users.data && withViewers(users.data, rating.viewers ?? [], myId).filter((u) => u.ID);

  const toggle = (id: number) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('shareRatingWith')}</DialogTitle>
        <DialogDescription>{t('selectUsersToShare')}</DialogDescription>
      </DialogHeader>
      {users.isError ? (
        <StatePanel
          error
          icon={CircleAlert}
          title={t('failedToLoadUsers')}
          action={<Button onClick={() => users.refetch()}>{t('tryAgain')}</Button>}
        />
      ) : !list ? (
        <div className="flex flex-col items-center gap-2 py-6 text-muted-foreground">
          <Spinner className="my-0" />
          <p>{t('loadingUsers')}</p>
        </div>
      ) : list.length === 0 ? (
        <StatePanel icon={Users} title={t('noUsersAvailable')} />
      ) : (
        <>
          {original.length > 0 && (
            <Button
              variant="outline"
              className="justify-self-start"
              disabled={pending || selected.length === 0}
              onClick={() => setSelected([])}
            >
              {t('makePrivate')}
            </Button>
          )}
          <ul className="flex max-h-80 flex-col overflow-y-auto">
            {list.map((u) => {
              const name = u.display_name || u.full_name || t('anonymousUser');
              return (
                <li key={u.ID}>
                  <label
                    htmlFor={`share-${u.ID}`}
                    className="flex cursor-pointer items-center gap-3 py-2"
                  >
                    <Checkbox
                      id={`share-${u.ID}`}
                      checked={selected.includes(u.ID)}
                      disabled={pending}
                      onCheckedChange={() => toggle(u.ID)}
                    />
                    <Avatar aria-hidden className="size-9 bg-secondary">
                      {u.avatar ? (
                        <AvatarImage src={u.avatar} alt="" />
                      ) : (
                        <AvatarFallback>{initials(u)}</AvatarFallback>
                      )}
                    </Avatar>
                    <span className="min-w-0 flex-1 truncate">{name}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <DialogFooter>
        <Button variant="outline" disabled={pending} onClick={onCancel}>
          {t('cancel')}
        </Button>
        <Button disabled={!changed || pending} onClick={() => onSave(diff)}>
          {t(changed ? 'saveChanges' : 'noChanges')}
        </Button>
      </DialogFooter>
    </>
  );
}
