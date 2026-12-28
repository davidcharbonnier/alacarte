import { useState } from 'react';
import { Image, View } from 'react-native';
import { cn } from '../lib/utils';
import { TypeIcon } from './type-icon';

/** Item photo, with the type icon on its colour as the fallback while it loads and when it fails or is missing. Square `size` dp, or fills its parent without `size`. */
export function ItemThumb({
  src,
  icon,
  color,
  size,
  className,
}: {
  src?: string | null;
  icon?: string | null;
  color?: string | null;
  /** side in dp; omit to fill the parent */
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <View
      className={cn(
        'bg-muted items-center justify-center overflow-hidden rounded-lg',
        !size && 'size-full',
        className,
      )}
      style={size ? { width: size, height: size } : undefined}
    >
      <TypeIcon icon={icon} color={color} size={size ? Math.round(size / 2) : 40} />
      {!!src && src !== failed && (
        <Image
          accessibilityIgnoresInvertColors
          source={{ uri: src }}
          resizeMode="cover"
          style={{ position: 'absolute', width: '100%', height: '100%' }}
          onError={() => setFailed(src)}
        />
      )}
    </View>
  );
}
