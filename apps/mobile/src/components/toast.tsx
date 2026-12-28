import { Toast } from '@alacarte/ui-native/components/toast';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Kind = 'success' | 'error' | 'warning' | 'loading';

// FEED-01..03: success 2 s, error and warning 3 s with Dismiss, loading stays until replaced or cleared (30 s cap).
export const TOAST_MS: Record<Kind, number> = {
  success: 2000,
  error: 3000,
  warning: 3000,
  loading: 30000,
};

type Toasts = {
  success: (message: string) => void;
  error: (message: string) => void;
  warning: (message: string) => void;
  loading: (message: string) => void;
  clear: () => void;
};

const ToastContext = createContext<Toasts | null>(null);

/** One toast at a time; a new one replaces the current one. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ kind: Kind; message: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const clear = useCallback(() => {
    clearTimeout(timer.current);
    setToast(null);
  }, []);
  const show = useCallback(
    (kind: Kind) => (message: string) => {
      clearTimeout(timer.current);
      setToast({ kind, message });
      timer.current = setTimeout(() => setToast(null), TOAST_MS[kind]);
    },
    [],
  );
  useEffect(() => () => clearTimeout(timer.current), []);

  const api = useMemo(
    () => ({
      success: show('success'),
      error: show('error'),
      warning: show('warning'),
      loading: show('loading'),
      clear,
    }),
    [show, clear],
  );
  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast && <ToastHost {...toast} onDismiss={clear} />}
    </ToastContext.Provider>
  );
}

export function useToast(): Toasts {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

function ToastHost({
  kind,
  message,
  onDismiss,
}: {
  kind: Kind;
  message: string;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      className="absolute inset-x-4 items-center"
      style={{ bottom: insets.bottom + 16 }}
    >
      <Toast
        kind={kind}
        message={message}
        className="w-full max-w-[600px]"
        dismissLabel={kind === 'error' || kind === 'warning' ? t('dismiss') : undefined}
        onDismiss={onDismiss}
      />
    </View>
  );
}
