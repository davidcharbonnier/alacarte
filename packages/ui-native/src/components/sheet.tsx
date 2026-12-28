import * as DialogPrimitive from '@rn-primitives/dialog';
import X from 'lucide-react-native/icons/x';
import type * as React from 'react';
import { Platform, View } from 'react-native';
import { ReduceMotion, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { cn } from '../lib/utils';
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from './dialog';
import { Icon } from './icon';
import { NativeOnlyAnimatedView } from './native-only-animated-view';

const Sheet = DialogPrimitive.Root;
const SheetTrigger = DialogTrigger;
const SheetClose = DialogClose;
const SheetHeader = DialogHeader;
const SheetFooter = DialogFooter;
const SheetTitle = DialogTitle;
const SheetDescription = DialogDescription;

/** Bottom sheet on phones (the side sheet is the web twin's desktop form). Dismissed by the overlay, the close button or back. */
function SheetContent({
  className,
  portalHost,
  closeLabel = 'Close',
  bottomInset = 0,
  children,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  portalHost?: string;
  /** Localized accessibility label of the close button. */
  closeLabel?: string;
  /** Safe-area inset, added under the content (the app draws edge to edge). */
  bottomInset?: number;
}) {
  return (
    <DialogPortal hostName={portalHost}>
      <DialogOverlay className="items-center justify-end p-0">
        <DialogPrimitive.Content
          className={cn(
            'bg-popover border-border z-50 w-full max-w-xl flex-col rounded-t-2xl border-x border-t shadow-lg shadow-black/5',
            Platform.select({ web: 'animate-in slide-in-from-bottom duration-200' }),
            className,
          )}
          {...props}
        >
          <NativeOnlyAnimatedView
            entering={SlideInDown.duration(220).reduceMotion(ReduceMotion.System)}
            exiting={SlideOutDown.duration(180).reduceMotion(ReduceMotion.System)}
            className="gap-4 px-6 pt-3"
            style={{ paddingBottom: 32 + bottomInset }}
          >
            <View className="bg-border mb-1 h-1.5 w-10 self-center rounded-full" />
            {children}
            <DialogPrimitive.Close
              className="absolute right-4 top-4 rounded active:opacity-70"
              hitSlop={14}
              aria-label={closeLabel}
            >
              <Icon as={X} className="text-muted-foreground size-4 shrink-0" />
            </DialogPrimitive.Close>
          </NativeOnlyAnimatedView>
        </DialogPrimitive.Content>
      </DialogOverlay>
    </DialogPortal>
  );
}

export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
};
