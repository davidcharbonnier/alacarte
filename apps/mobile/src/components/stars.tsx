import { View } from 'react-native';
import { Icon } from './icon';

const NAMES = ['star-border', 'star-half', 'star'] as const;

/** Five stars for a 0-5 grade in 0.5 steps (RATE-01): full, half and empty. */
export function Stars({
  grade,
  color,
  size = 20,
}: {
  grade: number;
  color: string;
  size?: number;
}) {
  return (
    <View
      style={{ flexDirection: 'row' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <Icon
          key={i}
          name={NAMES[Math.max(0, Math.min(2, Math.round((grade - i) * 2)))]}
          size={size}
          color={color}
        />
      ))}
    </View>
  );
}
