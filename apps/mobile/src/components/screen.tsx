import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MAX_WIDTH, spacing, useTheme } from '../theme';

/** Centered 600 px column (APP-03). `fullBleed` drops the cap and padding for lists. */
export function Screen({ children, fullBleed }: { children: ReactNode; fullBleed?: boolean }) {
  const theme = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <View
        style={{
          flex: 1,
          width: '100%',
          alignSelf: 'center',
          ...(fullBleed ? {} : { maxWidth: MAX_WIDTH, padding: spacing.md }),
        }}
      >
        {children}
      </View>
    </SafeAreaView>
  );
}
