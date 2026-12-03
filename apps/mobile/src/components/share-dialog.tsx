import type { components } from '@alacarte/api-client';
import { shareDiff, shareToast, withViewers } from '@alacarte/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { cause, failureMessage } from '../lib/request-error';
import { useShareableUsers, useShareRating } from '../lib/share';
import { spacing, useTheme } from '../theme';
import { Avatar } from './avatar';
import { Button } from './button';
import { ConfirmDialog } from './confirm-dialog';
import { Icon } from './icon';
import { StatePanel } from './state-panel';
import { useToast } from './toast';

type Rating = components['schemas']['Rating'];

const LIST_MAX_HEIGHT = 320;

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
  const theme = useTheme();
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
          icon="error-outline"
          title={t('failedToLoadUsers')}
          message={cause(t, users.error)}
          action={{ label: t('tryAgain'), onPress: () => users.refetch() }}
        />
      ) : !list ? (
        <View style={{ alignItems: 'center', gap: spacing.sm, padding: spacing.md }}>
          <ActivityIndicator color={theme.primary} />
          <Text style={{ color: theme.mutedForeground }}>{t('loadingUsers')}</Text>
        </View>
      ) : list.length === 0 ? (
        <StatePanel icon="people-outline" title={t('noUsersAvailable')} />
      ) : (
        <>
          {original.length > 0 && (
            <View style={{ alignItems: 'flex-start' }}>
              <Button
                variant="outline"
                label={t('makePrivate')}
                disabled={isPending || selected.length === 0}
                onPress={() => setSelected([])}
              />
            </View>
          )}
          <ScrollView style={{ maxHeight: LIST_MAX_HEIGHT }}>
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
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    paddingVertical: spacing.sm,
                  }}
                >
                  <Icon
                    name={checked ? 'check-box' : 'check-box-outline-blank'}
                    color={checked ? theme.primary : theme.mutedForeground}
                  />
                  <Avatar name={name} uri={u.avatar} size={36} />
                  <Text style={{ flex: 1, color: theme.foreground }}>{name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      )}
    </ConfirmDialog>
  );
}
