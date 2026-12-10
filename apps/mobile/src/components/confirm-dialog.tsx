import { Button } from '@alacarte/ui-native/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@alacarte/ui-native/components/dialog';
import { Text } from '@alacarte/ui-native/components/text';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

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
  return (
    <Dialog open={visible} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent closeLabel={t('close')} className="max-w-[500px]">
        <DialogHeader>
          <DialogTitle role="heading">{title}</DialogTitle>
          {message ? <DialogDescription>{message}</DialogDescription> : null}
        </DialogHeader>
        {children ? <View className="gap-3">{children}</View> : null}
        <DialogFooter>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            disabled={confirmDisabled}
            onPress={onConfirm}
          >
            <Text>{confirmLabel}</Text>
          </Button>
          {hideCancel ? null : (
            <Button variant="ghost" onPress={onCancel}>
              <Text>{t('cancel')}</Text>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
