import CircleAlert from 'lucide-react-native/icons/circle-alert';
import Square from 'lucide-react-native/icons/square';
import SquareCheck from 'lucide-react-native/icons/square-check';
import Users from 'lucide-react-native/icons/users';
import { type ReactNode, useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { cn } from '../lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from './avatar';
import { Button } from './button';
import { Icon } from './icon';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './sheet';
import { StatePanel } from './state-panel';
import { Text } from './text';

export type ShareUser = { id: number; name: string; avatar?: string | null; initials: string };

/** Its own component so the image source keeps one identity: a new one restarts the load. */
function ShareAvatar({ user }: { user: ShareUser }) {
  const source = useMemo(() => (user.avatar ? { uri: user.avatar } : null), [user.avatar]);
  return (
    <Avatar
      alt=""
      className="size-9"
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {source ? <AvatarImage source={source} /> : null}
      <AvatarFallback className="bg-secondary">
        <Text className="text-secondary-foreground text-sm font-semibold">{user.initials}</Text>
      </AvatarFallback>
    </Avatar>
  );
}

/**
 * Pick the people a rating is shared with, in a bottom sheet. Stateless: the app owns the
 * selection, loading and saving. `users` undefined = loading, `error` = the list failed to load
 * (the retry button calls `onRetry`).
 */
export function ShareSheet({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  closeLabel,
  users,
  error,
  errorBody,
  onRetry,
  selected,
  onToggle,
  pending,
  changed,
  onSave,
  onCancel,
  saveLabel,
  cancelLabel,
  makePrivate,
  labels,
  bottomInset,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** the element that opens the sheet */
  trigger?: ReactNode;
  title: string;
  description: string;
  closeLabel?: string;
  users?: ShareUser[];
  error?: boolean;
  /** why the list failed to load */
  errorBody?: string;
  onRetry?: () => void;
  selected: number[];
  onToggle: (id: number) => void;
  /** a save is running: controls are disabled */
  pending?: boolean;
  /** the selection differs from what is saved */
  changed: boolean;
  onSave: () => void;
  onCancel: () => void;
  saveLabel: string;
  cancelLabel: string;
  /** clears the selection, shown when it is set */
  makePrivate?: { label: string; onSelect: () => void; disabled?: boolean };
  labels: { loading: string; loadError: string; retry: string; empty: string };
  /** native only: safe-area inset under the sheet */
  bottomInset?: number;
}) {
  // The sheet has no scroll of its own: the list gives way on a short screen.
  const listHeight = Math.min(256, useWindowDimensions().height * 0.3);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {trigger ? <SheetTrigger asChild>{trigger}</SheetTrigger> : null}
      <SheetContent closeLabel={closeLabel} bottomInset={bottomInset}>
        <SheetHeader>
          <SheetTitle role="heading">{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        {error ? (
          <StatePanel
            error
            icon={CircleAlert}
            title={labels.loadError}
            body={errorBody}
            action={
              <Button onPress={onRetry}>
                <Text>{labels.retry}</Text>
              </Button>
            }
          />
        ) : !users ? (
          <View className="items-center gap-2 p-3">
            <ActivityIndicator colorClassName="accent-primary" />
            <Text className="text-muted-foreground">{labels.loading}</Text>
          </View>
        ) : users.length === 0 ? (
          <StatePanel icon={Users} title={labels.empty} />
        ) : (
          <>
            {makePrivate ? (
              <Button
                variant="outline"
                className="self-start"
                disabled={makePrivate.disabled}
                onPress={makePrivate.onSelect}
              >
                <Text>{makePrivate.label}</Text>
              </Button>
            ) : null}
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: listHeight }}>
              {users.map((u) => {
                const checked = selected.includes(u.id);
                return (
                  <Pressable
                    key={u.id}
                    accessibilityRole="checkbox"
                    accessibilityLabel={u.name}
                    accessibilityState={{ checked, disabled: !!pending }}
                    aria-checked={checked}
                    disabled={pending}
                    onPress={() => onToggle(u.id)}
                    className={cn(
                      'min-h-11 flex-row items-center gap-4 py-2',
                      pending && 'opacity-50',
                    )}
                  >
                    <Icon
                      as={checked ? SquareCheck : Square}
                      className={checked ? 'text-primary' : 'text-muted-foreground'}
                    />
                    <ShareAvatar user={u} />
                    <Text numberOfLines={1} className="flex-1">
                      {u.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        )}
        <SheetFooter>
          <Button variant="ghost" disabled={pending} onPress={onCancel}>
            <Text>{cancelLabel}</Text>
          </Button>
          <Button disabled={!changed || pending} onPress={onSave}>
            <Text>{saveLabel}</Text>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
