import { toast } from '@alacarte/ui/components/sonner';
import { i18n } from './i18n';

/**
 * FEED-01..03: success 2 s, error and warning 3 s with a Dismiss action, loading stays until replaced (40 s cap).
 * The cap is longer than the 30 s request timeout (`REQUEST_TIMEOUT`), so a request that aborts at 30 s
 * still finds its loading toast to replace with the timeout error.
 */
export const TOAST_MS = { success: 2000, error: 3000, warning: 3000, loading: 40_000 } as const;

type Id = string | number;

// Sonner never times a loading toast out, so the cap is ours. A result under the same id cancels it.
const caps = new Map<Id, ReturnType<typeof setTimeout>>();
const uncap = (id: Id) => {
  clearTimeout(caps.get(id));
  caps.delete(id);
};

function result(kind: 'success' | 'error' | 'warning') {
  return (message: string, id?: Id) => {
    if (id !== undefined) uncap(id);
    return toast[kind](message, {
      id,
      duration: TOAST_MS[kind],
      // Sonner closes a toast when its action is clicked.
      action: kind === 'success' ? undefined : { label: i18n.t('dismiss'), onClick: () => {} },
    });
  };
}

/** The one toast API of the web app: call sites never use `toast` directly. `loading` returns the id to pass to the result toast. */
export const notify = {
  success: result('success'),
  error: result('error'),
  warning: result('warning'),
  loading(message: string): Id {
    const id = toast.loading(message);
    caps.set(
      id,
      setTimeout(() => {
        caps.delete(id);
        toast.dismiss(id);
      }, TOAST_MS.loading),
    );
    return id;
  },
};
