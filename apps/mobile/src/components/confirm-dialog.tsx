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
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  destructive?: boolean;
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
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'flex-end',
              gap: spacing.sm,
            }}
          >
            <Button variant="text" label={t('cancel')} onPress={onCancel} />
            <Button
              variant={destructive ? 'destructive' : 'primary'}
              label={confirmLabel}
              onPress={onConfirm}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
