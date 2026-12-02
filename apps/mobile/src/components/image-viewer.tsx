import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, VIEWER } from '../theme';
import { Icon } from './icon';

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
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: VIEWER.background }}>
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('close')}
          onPress={onClose}
          hitSlop={spacing.sm}
          style={{ position: 'absolute', top: insets.top + spacing.sm, right: spacing.md }}
        >
          <Icon name="close" color={VIEWER.foreground} />
        </Pressable>
      </GestureHandlerRootView>
    </Modal>
  );
}
