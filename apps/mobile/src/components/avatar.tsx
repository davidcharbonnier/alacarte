import { Image } from 'expo-image';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../theme';

/** Profile picture with initials fallback; a failing image is silent (FEED-05). */
export function Avatar({
  name,
  uri,
  size = 40,
}: {
  name: string;
  uri?: string | null;
  size?: number;
}) {
  const theme = useTheme();
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (uri && uri !== failedUri) {
    return (
      <Image
        accessibilityLabel={name}
        source={{ uri }}
        style={box}
        onError={() => setFailedUri(uri)}
      />
    );
  }
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={name}
      style={{
        ...box,
        backgroundColor: theme.primary,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: theme.primaryForeground, fontWeight: '600', fontSize: size / 2.5 }}>
        {name.trim().charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}
