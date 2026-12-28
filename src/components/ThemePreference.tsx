import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme, View } from 'react-native';
import { ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useSQLiteContext } from 'expo-sqlite';
import { PaperProvider } from 'react-native-paper';
import { getSettings, setTheme } from '@/src/db/queries';
import { parseThemePreference, resolveDark, type ThemePreference } from '@/src/lib/themePref';
import {
  darkTheme,
  darkThemeSystem,
  lightTheme,
  lightThemeSystem,
  navDarkTheme,
  navDarkThemeSystem,
  navLightTheme,
  navLightThemeSystem,
} from '@/src/theme';

type Ctx = {
  preference: ThemePreference;
  setPreference: (next: ThemePreference) => Promise<void>;
  reload: () => Promise<void>;
  dark: boolean;
  inter: boolean;
};

const ThemePrefContext = createContext<Ctx | null>(null);

export function useThemePreference(): Ctx {
  const ctx = useContext(ThemePrefContext);
  if (!ctx) throw new Error('useThemePreference fuera de ThemePreferenceProvider');
  return ctx;
}

/** Carga la preferencia, aplica el tema y oculta el splash cuando fuentes y ajustes están listos. */
export function ThemePreferenceProvider({
  children,
  fontsReady,
  inter,
}: {
  children: ReactNode;
  fontsReady: boolean;
  inter: boolean;
}) {
  const db = useSQLiteContext();
  const systemDark = useColorScheme() === 'dark';
  const [preference, setPref] = useState<ThemePreference>('system');
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    try {
      const st = await getSettings(db);
      setPref(parseThemePreference(st.theme));
    } catch (e) {
      console.error(e);
      setPref('system');
    } finally {
      setLoaded(true);
    }
  }, [db]);

  useEffect(() => {
    reload();
  }, [reload]);

  const dark = resolveDark(preference, systemDark);
  const ready = loaded && fontsReady;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  const setPreference = useCallback(
    async (next: ThemePreference) => {
      setPref(next);
      try {
        await setTheme(db, next);
      } catch (e) {
        console.error(e);
        await reload();
      }
    },
    [db, reload],
  );

  const value = useMemo(
    () => ({ preference, setPreference, reload, dark, inter }),
    [preference, setPreference, reload, dark, inter],
  );

  const paper = inter ? (dark ? darkTheme : lightTheme) : dark ? darkThemeSystem : lightThemeSystem;
  const nav = inter ? (dark ? navDarkTheme : navLightTheme) : dark ? navDarkThemeSystem : navLightThemeSystem;

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(paper.colors.background).catch(() => {});
  }, [paper.colors.background]);

  return (
    <ThemePrefContext.Provider value={value}>
      {ready ? (
        <PaperProvider theme={paper}>
          <ThemeProvider value={nav}>
            <StatusBar style={dark ? 'light' : 'dark'} />
            {children}
          </ThemeProvider>
        </PaperProvider>
      ) : (
        <View style={{ flex: 1, backgroundColor: dark ? '#09090B' : '#F8F9FA' }} />
      )}
    </ThemePrefContext.Provider>
  );
}
