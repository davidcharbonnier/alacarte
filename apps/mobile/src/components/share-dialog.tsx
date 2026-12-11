import type { components } from '@alacarte/api-client';
import { shareDiff, shareToast, withViewers } from '@alacarte/domain';
import { Button } from '@alacarte/ui-native/components/button';
import { Icon } from '@alacarte/ui-native/components/icon';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Text } from '@alacarte/ui-native/components/text';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import Square from 'lucide-react-native/icons/square';
import SquareCheck from 'lucide-react-native/icons/square-check';
import Users from 'lucide-react-native/icons/users';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { cause, failureMessage } from '../lib/request-error';
import { useShareableUsers, useShareRating } from '../lib/share';
import { Avatar } from './avatar';
import { ConfirmDialog } from './confirm-dialog';
import { useToast } from './toast';

type Rating = components['schemas']['Rating'];

/**
 * Share dialog for the viewer's own rating (SHARE-02..09): pre-selects the current viewers, saves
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
    <ConfirmDialog
      visible
      title={t('shareRatingWith')}
      message={t('selectUsersToShare')}
      confirmLabel={t(changed ? 'saveChanges' : 'noChanges')}
      confirmDisabled={!changed || isPending}
      hideCancel={isPending}
      onConfirm={save}
      onCancel={onClose}
    >
      {users.isError ? (
        <StatePanel
          error
          icon={CircleAlert}
          title={t('failedToLoadUsers')}
          body={cause(t, users.error)}
          action={
            <Button onPress={() => users.refetch()}>
              <Text>{t('tryAgain')}</Text>
            </Button>
          }
        />
      ) : !list ? (
        <View className="items-center gap-2 p-3">
          <ActivityIndicator colorClassName="accent-primary" />
          <Text className="text-muted-foreground">{t('loadingUsers')}</Text>
        </View>
      ) : list.length === 0 ? (
        <StatePanel icon={Users} title={t('noUsersAvailable')} />
      ) : (
        <>
          {original.length > 0 && (
            <View className="items-start">
              <Button
                variant="outline"
                disabled={isPending || selected.length === 0}
                onPress={() => setSelected([])}
              >
                <Text>{t('makePrivate')}</Text>
              </Button>
            </View>
          )}
          <ScrollView showsVerticalScrollIndicator={false} className="max-h-80">
            {list.map((u) => {
              const name = u.display_name || u.full_name || t('anonymousUser');
              const checked = selected.includes(u.ID);
              return (
                <Pressable
                  key={u.ID}
                  accessibilityRole="checkbox"
                  accessibilityLabel={name}
                  accessibilityState={{ checked, disabled: isPending }}
                  disabled={isPending}
                  onPress={() => toggle(u.ID)}
                  className="min-h-11 flex-row items-center gap-4 py-2"
                >
                  <Icon
                    as={checked ? SquareCheck : Square}
                    className={checked ? 'text-primary' : 'text-muted-foreground'}
                  />
                  <Avatar name={name} uri={u.avatar} size={36} />
                  <Text className="flex-1">{name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      )}
    </ConfirmDialog>
  );
}
