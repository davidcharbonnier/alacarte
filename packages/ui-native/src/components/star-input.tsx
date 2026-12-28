import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { cn } from '../lib/utils';
import { MAX_GRADE, StarRating } from './star-rating';

/** A touch position `x` inside a star row `width` wide to the grade (0.5 steps, clamped to 0-5). */
export function gradeAt(x: number, width: number): number {
  if (!(width > 0)) return 0;
  return Math.min(MAX_GRADE, Math.max(0, Math.ceil((x / width) * MAX_GRADE * 2) / 2));
}

/**
 * Tap or drag across the star row, the position maps to a 0.5 step. Screen readers get one
 * adjustable control (swipe up/down = +/- 0.5). Needs a `GestureHandlerRootView` at the app root.
 */
export function StarInput({
  value,
  onChange,
  label,
  valueText,
  disabled,
  size = 44,
  className,
}: {
  value: number;
  onChange: (grade: number) => void;
  /** accessible name of the control */
  label: string;
  /** spoken value, e.g. the localized `4,5 / 5`; default `4.5 / 5` */
  valueText?: string;
  disabled?: boolean;
  /** star size in dp (the row is the touch target: keep it at 44 or more) */
  size?: number;
  className?: string;
}) {
  const width = size * MAX_GRADE;
  const step = (d: number) => onChange(Math.min(MAX_GRADE, Math.max(0, value + d)));
  // minDistance 0: the touch itself selects, a drag keeps adjusting.
  const pan = Gesture.Pan()
    .enabled(!disabled)
    .runOnJS(true)
    .minDistance(0)
    .onBegin((e) => onChange(gradeAt(e.x, width)))
    .onUpdate((e) => onChange(gradeAt(e.x, width)));
  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !!disabled }}
        accessibilityValue={{
          min: 0,
          max: MAX_GRADE,
          now: value,
          text: valueText ?? `${value.toFixed(1)} / ${MAX_GRADE}`,
        }}
        accessibilityActions={disabled ? [] : [{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          if (!disabled) step(e.nativeEvent.actionName === 'increment' ? 0.5 : -0.5);
        }}
        // react-native-web ignores `accessibilityValue` and needs the ARIA form of the slider.
        aria-disabled={disabled}
        aria-valuemin={0}
        aria-valuemax={MAX_GRADE}
        aria-valuenow={value}
        aria-valuetext={valueText ?? `${value.toFixed(1)} / ${MAX_GRADE}`}
        className={cn('self-start', disabled && 'opacity-50', className)}
        style={{ width }}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          aria-hidden
        >
          <StarRating grade={value} size={size} variant="personal" label="" />
        </View>
      </View>
    </GestureDetector>
  );
}
