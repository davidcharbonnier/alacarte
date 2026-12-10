import { useState } from 'react';
import { Image, View } from 'react-native';
import { cn } from '../lib/utils';
import { TypeIcon } from './type-icon';

/** Item photo, with the type icon on its colour as the fallback while it loads and when it fails or is missing. */
export function ItemThumb({
  uri,
  icon,
  color,
  size = 60,
  className,
}: {
  uri?: string | null;
  icon?: string | null;
  color?: string | null;
  size?: number;
  className?: string;
}) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  return (
    <View
      className={cn('bg-muted items-center justify-center overflow-hidden rounded-lg', className)}
      style={{ width: size, height: size }}
    >
      <TypeIcon icon={icon} color={color} size={Math.round(size / 2)} />
      {!!uri && uri !== failedUri && (
        <Image
          accessibilityIgnoresInvertColors
          source={{ uri }}
          resizeMode="cover"
          style={{ position: 'absolute', width: size, height: size }}
          onError={() => setFailedUri(uri)}
        />
      )}
    </View>
  );
}
