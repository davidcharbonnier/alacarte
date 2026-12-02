import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, Text, View } from 'react-native';
import { DIALOG_MAX_WIDTH, radii, spacing, useTheme } from '../theme';
import { Button } from './button';

/** Modal with `cancel` + action (FEED-04). Capped at 500 px (DSN-06). */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  destructive,
  confirmDisabled,
  hideCancel,
  children,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  destructive?: boolean;
  confirmDisabled?: boolean;
  /** Info dialogs and a busy state: the action is the only button. */
  hideCancel?: boolean;
  /** Extra body below the message, e.g. a typed confirmation field (D-13). */
  children?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onCancel}>
      <Pressable
        accessible={false}
        onPress={onCancel}
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.5)',
          alignItems: 'center',
          justifyContent: 'center',
          padding: spacing.lg,
        }}
      >
        {/* Inner Pressable swallows taps so only the scrim dismisses. */}
        <Pressable
          accessible={false}
          accessibilityViewIsModal
          style={{
            width: '100%',
            maxWidth: DIALOG_MAX_WIDTH,
            backgroundColor: theme.card,
            borderRadius: radii.xl,
            padding: spacing.lg,
            gap: spacing.md,
          }}
        >
          <Text
            accessibilityRole="header"
            style={{ color: theme.foreground, fontSize: 20, fontWeight: '600' }}
          >
            {title}
          </Text>
          {message ? <Text style={{ color: theme.mutedForeground }}>{message}</Text> : null}
          {children}
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'flex-end',
              gap: spacing.sm,
            }}
          >
            {hideCancel ? null : <Button variant="text" label={t('cancel')} onPress={onCancel} />}
            <Button
              variant={destructive ? 'destructive' : 'primary'}
              disabled={confirmDisabled}
              label={confirmLabel}
              onPress={onConfirm}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
