import { Text } from 'react-native';
import { useTheme } from '../theme';
import { Screen } from './screen';

/** Placeholder for a screen a later 7.x slice builds. */
export function Stub({ title }: { title: string }) {
  const theme = useTheme();
  return (
    <Screen>
      <Text
        accessibilityRole="header"
        style={{ color: theme.foreground, fontSize: 24, fontWeight: '600' }}
      >
        {title}
      </Text>
    </Screen>
  );
}
