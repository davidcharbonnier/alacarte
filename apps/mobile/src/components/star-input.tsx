import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { formatGrade, gradeAt, MAX_GRADE } from '../lib/ratings';
import { useTheme } from '../theme';
import { Stars } from './stars';

/**
 * Star input (RATE-02): tap or drag across the row, the position maps to a 0.5 step. Screen
 * readers get one adjustable control (swipe up/down = +/- 0.5).
 */
export function StarInput({
  value,
  onChange,
  size = 44,
}: {
  value: number;
  onChange: (grade: number) => void;
  size?: number;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const width = size * MAX_GRADE;
  const step = (d: number) => onChange(Math.min(MAX_GRADE, Math.max(0, value + d)));
  // minDistance 0: the touch itself selects, a drag keeps adjusting.
  const pan = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .onBegin((e) => onChange(gradeAt(e.x, width)))
    .onUpdate((e) => onChange(gradeAt(e.x, width)));
  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('yourRating')}
        accessibilityValue={{
          min: 0,
          max: MAX_GRADE,
          now: value,
          text: `${formatGrade(value, i18n.language)} / ${MAX_GRADE}`,
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 0.5 : -0.5)}
        style={{ width, alignSelf: 'flex-start' }}
      >
        <Stars grade={value} color={theme.personal} size={size} />
      </View>
    </GestureDetector>
  );
}
