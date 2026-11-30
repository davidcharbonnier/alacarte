import { useColorScheme } from 'react-native';

// The only place mobile colors live. Mirrors the M3 tokens in packages/ui/src/styles.css
// (deep purple seed, same as the Flutter client); keep both in sync until a shared tokens file exists.
const light = {
  background: '#fef7ff',
  foreground: '#1d1b20',
  primary: '#673ab7',
  primaryForeground: '#ffffff',
  mutedForeground: '#49454f',
  destructive: '#b3261e',
};

const dark: typeof light = {
  background: '#141218',
  foreground: '#e6e0e9',
  primary: '#d0bcff',
  primaryForeground: '#381e72',
  mutedForeground: '#cac4d0',
  destructive: '#f2b8b5',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
