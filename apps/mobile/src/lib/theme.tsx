import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { Uniwind, useUniwind } from 'uniwind';
import type { ThemePreference } from './preferences';

type ThemeContextValue = {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

// Seeded by the root layout from the saved preference (`readTheme()`, SET-02); the settings screen saves changes.
// Uniwind owns the resolved light/dark state (`system` follows the device); the colours are its CSS variables.
export function ThemeProvider({
  initial = 'system',
  children,
}: {
  initial?: ThemePreference;
  children: ReactNode;
}) {
  const [preference, setPreference] = useState(initial);
  useEffect(() => Uniwind.setTheme(preference), [preference]);
  const value = useMemo(() => ({ preference, setPreference }), [preference]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** SET-02 hook: the manual override and the resolved scheme (`system` already followed). */
export function useThemePreference() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useThemePreference must be used inside ThemeProvider');
  return { ...ctx, scheme: useUniwind().theme === 'dark' ? ('dark' as const) : ('light' as const) };
}
