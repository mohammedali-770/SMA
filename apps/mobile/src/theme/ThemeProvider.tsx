import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme, type ColorSchemeName } from 'react-native';

import { darkPalette, lightPalette, type AppPalette } from './palette';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'sm.appearance';

export function parseThemePreference(value: unknown): ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark' ? value : 'system';
}

// React Native 0.88 types `useColorScheme()` as `ColorSchemeName | null`, and
// `ColorSchemeName` no longer includes null, so the absent case is named here.
export function resolveTheme(preference: ThemePreference, deviceScheme: ColorSchemeName | null | undefined): ResolvedTheme {
  if (preference === 'light' || preference === 'dark') return preference;
  return deviceScheme === 'dark' ? 'dark' : 'light';
}

interface ThemeValue {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  /**
   * False until the saved preference has been read. Before that `resolved` is
   * only the phone's setting, so the launch screen waits for it.
   */
  loaded: boolean;
  colors: AppPalette;
  setPreference: (preference: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const deviceScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (alive) setPreferenceState(parseThemePreference(stored));
      })
      .catch(() => {})
      // A failed read must not hold the launch screen: the phone's setting stands.
      .finally(() => {
        if (alive) setLoaded(true);
      });
    return () => { alive = false; };
  }, []);

  const setPreference = (next: ThemePreference) => {
    setPreferenceState(next);
    void AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  };

  const resolved = resolveTheme(preference, deviceScheme);
  const colors = resolved === 'dark' ? darkPalette : lightPalette;

  const value = useMemo<ThemeValue>(
    () => ({ preference, resolved, loaded, colors, setPreference }),
    [preference, resolved, loaded, colors],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) {
    return {
      preference: 'system',
      resolved: 'light',
      loaded: true,
      colors: lightPalette,
      setPreference: () => {},
    };
  }
  return value;
}

export function useThemeColors(): AppPalette {
  return useTheme().colors;
}
