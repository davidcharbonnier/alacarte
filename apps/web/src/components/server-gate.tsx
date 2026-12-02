import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@alacarte/ui/components/alert-dialog';
import { Button } from '@alacarte/ui/components/button';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { CloudOff, Loader2 } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { connection } from '../lib/connection';

/**
 * OFF-08 (D-W1): blocking full-page panel with a retry button while the API is unreachable. A
 * controlled alert dialog (no way to dismiss it), so focus, `aria-hidden` and stacking above other
 * dialogs come from Radix. It wraps the whole app (sign-in included) but keeps it mounted, so
 * recovery returns to the same screen; the router and the queries are then re-run.
 */
export function ServerGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const status = useSyncExternalStore(connection.subscribe, connection.getState);
  const blocked = status !== 'online';
  const wasBlocked = useRef(false);
  const retryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (wasBlocked.current && !blocked) {
      void router.invalidate();
      void queryClient.invalidateQueries();
    }
    wasBlocked.current = blocked;
  }, [blocked, router, queryClient]);

  return (
    <>
      {/* inert: extra safety on top of Radix's aria-hidden and focus trap */}
      <div inert={blocked} className="contents">
        {children}
      </div>
      <AlertDialog open={blocked}>
        <AlertDialogContent
          // Radix only focuses a Cancel button on open; this panel has none
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            retryRef.current?.focus();
          }}
          className="inset-0 h-full max-h-none max-w-none translate-x-0 translate-y-0 content-center justify-items-center rounded-none border-0 bg-background text-center shadow-none sm:max-w-none"
        >
          <CloudOff className="size-12 text-muted-foreground" />
          <AlertDialogTitle className="text-2xl">{t('serverUnavailableTitle')}</AlertDialogTitle>
          <AlertDialogDescription className="max-w-md text-base">
            {t('serverUnavailableDescription')}
          </AlertDialogDescription>
          <Button ref={retryRef} onClick={() => void connection.check()}>
            {status === 'retrying' && <Loader2 className="animate-spin" />}
            {t('retry')}
          </Button>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
