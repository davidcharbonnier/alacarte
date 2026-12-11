import { Button } from '@alacarte/ui-native/components/button';
import { Icon } from '@alacarte/ui-native/components/icon';
import { Image } from 'expo-image';
import X from 'lucide-react-native/icons/x';
import { useTranslation } from 'react-i18next';
import { Modal } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { withUniwind } from 'uniwind';

// Uniwind ignores `className` on non-core components: wrap it or the black background is lost.
const Root = withUniwind(GestureHandlerRootView);

// DET-06 zoom range.
const MIN_SCALE = 0.5;
const MAX_SCALE = 4;

/**
 * Full-screen black image viewer with pinch-zoom 0.5x-4x and pan (DET-06). shortcut: pan is
 * unbounded, so a zoomed image can be dragged off screen; reopen to reset.
 */
export function ImageViewer({ uri, onClose }: { uri: string; onClose: () => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const scale = useSharedValue(1);
  const startScale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.value = Math.min(MAX_SCALE, Math.max(MIN_SCALE, startScale.value * e.scale));
    })
    .onEnd(() => {
      startScale.value = scale.value;
    });
  const pan = Gesture.Pan()
    .onUpdate((e) => {
      x.value = startX.value + e.translationX;
      y.value = startY.value + e.translationY;
    })
    .onEnd(() => {
      startX.value = x.value;
      startY.value = y.value;
    });
  const style = useAnimatedStyle(() => ({
    flex: 1,
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }));

  return (
    <Modal animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Root className="flex-1 bg-black">
        <GestureDetector gesture={Gesture.Simultaneous(pinch, pan)}>
          <Animated.View style={style}>
            <Image
              testID="viewer-image"
              source={{ uri }}
              cachePolicy="disk"
              contentFit="contain"
              style={{ flex: 1 }}
            />
          </Animated.View>
        </GestureDetector>
        {/* Black in both themes (DET-06): the close button is white, not a theme token. */}
        <Button
          variant="ghost"
          size="icon"
          accessibilityLabel={t('close')}
          onPress={onClose}
          className="absolute right-4"
          style={{ top: insets.top + 8 }}
        >
          <Icon as={X} className="text-white" />
        </Button>
      </Root>
    </Modal>
  );
}
