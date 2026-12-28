import CircleAlert from 'lucide-react-native/icons/circle-alert';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import Info from 'lucide-react-native/icons/info';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import { ActivityIndicator, View } from 'react-native';
import { FadeInDown, FadeOut, ReduceMotion } from 'react-native-reanimated';
import { cn } from '../lib/utils';
import { Button } from './button';
import { Icon } from './icon';
import { NativeOnlyAnimatedView } from './native-only-animated-view';
import { Text } from './text';

type Kind = 'success' | 'error' | 'warning' | 'info' | 'loading';

// Literal classes, the same fills as web's `Toaster`.
const SURFACE: Record<Kind, string> = {
  success: 'bg-success',
  error: 'bg-destructive',
  warning: 'bg-warning',
  info: 'bg-info',
  loading: 'bg-info',
};
const TEXT: Record<Kind, string> = {
  success: 'text-success-foreground',
  error: 'text-destructive-foreground',
  warning: 'text-warning-foreground',
  info: 'text-info-foreground',
  loading: 'text-info-foreground',
};

/**
 * One message with an icon (never colour alone). Announced politely. A dismiss button shows when
 * `onDismiss` and `dismissLabel` are given. The queueing and timing live in the app.
 */
export function Toast({
  kind,
  message,
  dismissLabel,
  onDismiss,
  className,
}: {
  kind: Kind;
  message: string;
  dismissLabel?: string;
  onDismiss?: () => void;
  className?: string;
}) {
  return (
    <NativeOnlyAnimatedView
      entering={FadeInDown.duration(200).reduceMotion(ReduceMotion.System)}
      exiting={FadeOut.duration(150).reduceMotion(ReduceMotion.System)}
    >
      <View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        className={cn(
          'min-h-12 flex-row items-center gap-3 rounded-lg px-4 py-2 shadow-lg shadow-black/10',
          SURFACE[kind],
          className,
        )}
      >
        {kind === 'loading' ? (
          // Decorative: the message says what is loading. Hidden through a wrapper, as
          // `ActivityIndicator` does not translate `aria-hidden` for the native spinner.
          <View
            aria-hidden
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <ActivityIndicator colorClassName="accent-info-foreground" />
          </View>
        ) : (
          <Icon
            as={
              { success: CircleCheck, error: CircleAlert, warning: TriangleAlert, info: Info }[kind]
            }
            className={cn('size-5', TEXT[kind])}
          />
        )}
        <Text className={cn('flex-1 text-sm font-medium', TEXT[kind])}>{message}</Text>
        {onDismiss && dismissLabel ? (
          <Button variant="ghost" size="sm" onPress={onDismiss} accessibilityLabel={dismissLabel}>
            <Text className={cn('font-semibold', TEXT[kind])}>{dismissLabel}</Text>
          </Button>
        ) : null}
      </View>
    </NativeOnlyAnimatedView>
  );
}
