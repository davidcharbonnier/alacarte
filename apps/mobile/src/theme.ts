import { createContext, createElement, type ReactNode, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

// The only place mobile colors live. Still the M3 deep purple of the Flutter client: web and admin moved to
// Sage & Terracotta (packages/tokens/theme.css); mobile follows with the Uniwind work (epic #259, ds.7-ds.9).
// The semantic colors (personal … info) serve DSN-01, FEED-01..03; web has them as `--success`, `--warning`, `--info` (and their `-foreground`) in packages/tokens/theme.css, with new values.
const light = {
  background: '#fef7ff',
  foreground: '#1d1b20',
  card: '#f7f2fa',
  border: '#cac4d0',
  input: '#79747e', // control outline, 3:1 against background
  primary: '#673ab7',
  primaryForeground: '#ffffff',
  muted: '#ece6f0',
  mutedForeground: '#49454f',
  destructive: '#b3261e',
  destructiveForeground: '#ffffff',
  personal: '#673ab7', // own rating: deep purple
  recommendation: '#2e7d32', // ratings from others: green
  community: '#bf360c', // community stats: orange (deep orange 900 keeps 4.5:1 text contrast)
  success: '#2e7d32',
  warning: '#bf360c',
  info: '#1565c0',
  onSemantic: '#ffffff', // text/icons on a solid success, warning or info fill
};

const dark: typeof light = {
  background: '#141218',
  foreground: '#e6e0e9',
  card: '#1d1b20',
  border: '#49454f',
  input: '#938f99',
  primary: '#d0bcff',
  primaryForeground: '#381e72',
  muted: '#2b2930',
  mutedForeground: '#cac4d0',
  destructive: '#f2b8b5',
  destructiveForeground: '#601410',
  personal: '#d0bcff',
  recommendation: '#81c784',
  community: '#ffb74d',
  success: '#81c784',
  warning: '#ffb74d',
  info: '#90caf9',
  onSemantic: '#141218',
};

export type Theme = typeof light;

/** DSN-02. */
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radii = { xs: 2, sm: 4, md: 8, lg: 12, xl: 16 } as const;
/** Flutter's `Colors.grey`, for a schema color that does not parse (DSN-03); same in both schemes. */
export const SCHEMA_FALLBACK_COLOR = '#9e9e9e';
/** Full-screen image viewer (DET-06): black in both schemes. */
export const VIEWER = { background: '#000000', foreground: '#ffffff' } as const;
export const MAX_WIDTH = 600;
export const DIALOG_MAX_WIDTH = 500;

export type ThemePreference = 'system' | 'light' | 'dark';

/** The OS value only matters for `system`. */
export function resolveScheme(
  preference: ThemePreference,
  system: string | null | undefined,
): 'light' | 'dark' {
  return (preference === 'system' ? system : preference) === 'dark' ? 'dark' : 'light';
}

type ThemeContextValue = {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
  scheme: 'light' | 'dark';
  theme: Theme;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

// Seeded by the root layout from the saved preference (`readTheme()`, SET-02); the settings screen saves changes.
export function ThemeProvider({
  initial = 'system',
  children,
}: {
  initial?: ThemePreference;
  children: ReactNode;
}) {
  const [preference, setPreference] = useState(initial);
  const system = useColorScheme();
  const value = useMemo(() => {
    const scheme = resolveScheme(preference, system);
    return { preference, setPreference, scheme, theme: scheme === 'dark' ? dark : light };
  }, [preference, system]);
  return createElement(ThemeContext.Provider, { value }, children);
}

/** Palette for the resolved scheme. Without a provider it follows the OS. */
export function useTheme(): Theme {
  const ctx = useContext(ThemeContext);
  const system = useColorScheme();
  return ctx ? ctx.theme : resolveScheme('system', system) === 'dark' ? dark : light;
}

/** SET-02 hook: read and change the manual override. */
export function useThemePreference() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useThemePreference must be used inside ThemeProvider');
  return { preference: ctx.preference, setPreference: ctx.setPreference, scheme: ctx.scheme };
}
