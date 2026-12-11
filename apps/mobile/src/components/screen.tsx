import { cn } from '@alacarte/ui-native/lib/utils';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { withUniwind } from 'uniwind';

// Uniwind only styles core RN components: without this, `className` on SafeAreaView is ignored (no flex-1, so the screen collapses to 0 height).
const Safe = withUniwind(SafeAreaView);

/** Centered 600 px column (APP-03). `fullBleed` drops the cap and padding for lists. `edges` leaves the bottom to the tab bar. */
export function Screen({
  children,
  fullBleed,
  edges,
}: {
  children: ReactNode;
  fullBleed?: boolean;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
}) {
  return (
    <Safe edges={edges} className="bg-background flex-1">
      <View className={cn('w-full flex-1 self-center', !fullBleed && 'max-w-[600px] p-4')}>
        {children}
      </View>
    </Safe>
  );
}
