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
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MAX_WIDTH, radii, spacing, useTheme } from '../theme';
import { Icon } from './icon';

type Kind = 'success' | 'error' | 'loading';

// FEED-01..03: success 2 s, error 3 s, loading stays until replaced or cleared (30 s cap).
export const TOAST_MS: Record<Kind, number> = { success: 2000, error: 3000, loading: 30000 };

type Toasts = {
  success: (message: string) => void;
  error: (message: string) => void;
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
    () => ({ success: show('success'), error: show('error'), loading: show('loading'), clear }),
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
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const background = { success: theme.success, error: theme.warning, loading: theme.info }[kind];
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: spacing.md,
        right: spacing.md,
        bottom: insets.bottom + spacing.md,
        alignItems: 'center',
      }}
    >
      <View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          width: '100%',
          maxWidth: MAX_WIDTH,
          backgroundColor: background,
          borderRadius: radii.md,
          padding: spacing.md,
        }}
      >
        {kind === 'success' && <Icon name="check-circle" color={theme.onSemantic} />}
        {kind === 'loading' && <ActivityIndicator color={theme.onSemantic} />}
        <Text style={{ flex: 1, color: theme.onSemantic }}>{message}</Text>
        {kind === 'error' && (
          <Pressable accessibilityRole="button" hitSlop={spacing.md} onPress={onDismiss}>
            <Text style={{ color: theme.onSemantic, fontWeight: '600' }}>{t('dismiss')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
