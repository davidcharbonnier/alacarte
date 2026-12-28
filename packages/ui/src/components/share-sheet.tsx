import { CircleAlert, Loader2, Users } from 'lucide-react';
import type { ReactNode } from 'react';

import { Avatar, AvatarFallback, AvatarImage } from './avatar';
import { Button } from './button';
import { Checkbox } from './checkbox';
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

export type ShareUser = { id: number; name: string; avatar?: string | null; initials: string };

/**
 * Pick the people a rating is shared with: a bottom sheet on phones, a side sheet from `md` up.
 * Stateless: the app owns the selection, loading and saving. `users` undefined = loading, `error` =
 * the list failed to load (the retry button calls `onRetry`).
 */
function ShareSheet({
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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** the element that opens the sheet (kept mounted, so focus returns to it) */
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
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {trigger && <SheetTrigger asChild>{trigger}</SheetTrigger>}
      <SheetContent closeLabel={closeLabel}>
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        {error ? (
          <StatePanel
            error
            icon={CircleAlert}
            title={labels.loadError}
            body={errorBody}
            className="py-6"
            action={<Button onClick={onRetry}>{labels.retry}</Button>}
          />
        ) : !users ? (
          <div className="flex flex-col items-center gap-2 py-6 text-muted-foreground">
            <Loader2 aria-hidden className="size-8 animate-spin" />
            <p role="status">{labels.loading}</p>
          </div>
        ) : users.length === 0 ? (
          <StatePanel icon={Users} title={labels.empty} className="py-6" />
        ) : (
          <>
            {makePrivate && (
              <Button
                variant="outline"
                className="self-start"
                disabled={makePrivate.disabled}
                onClick={makePrivate.onSelect}
              >
                {makePrivate.label}
              </Button>
            )}
            <ul className="flex min-h-0 flex-col overflow-y-auto">
              {users.map((u) => (
                <li key={u.id}>
                  <label
                    htmlFor={`share-${u.id}`}
                    className="flex cursor-pointer items-center gap-3 py-2"
                  >
                    <Checkbox
                      id={`share-${u.id}`}
                      checked={selected.includes(u.id)}
                      disabled={pending}
                      onCheckedChange={() => onToggle(u.id)}
                    />
                    <Avatar aria-hidden className="size-9 bg-secondary">
                      {u.avatar ? (
                        <AvatarImage src={u.avatar} alt="" />
                      ) : (
                        <AvatarFallback>{u.initials}</AvatarFallback>
                      )}
                    </Avatar>
                    <span className="min-w-0 flex-1 truncate">{u.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
        <SheetFooter>
          <Button variant="outline" disabled={pending} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button disabled={!changed || pending} onClick={onSave}>
            {saveLabel}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export { ShareSheet };
