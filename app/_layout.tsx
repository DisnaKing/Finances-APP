import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider } from 'expo-sqlite';
import { MonthProvider } from '@/src/components/MonthContext';
import { QuoteSync } from '@/src/components/QuoteSync';
import { ThemePreferenceProvider } from '@/src/components/ThemePreference';
import { migrate } from '@/src/db/schema';
import { interFontMap } from '@/src/typography';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(interFontMap);
  const fontsReady = fontsLoaded || !!fontError;
  // SQLiteProvider va fuera para que los portales de Paper (Dialog/Menu) puedan usar useSQLiteContext.
  return (
    <SQLiteProvider databaseName="mny.db" onInit={migrate} onError={(e) => console.error('SQLite', e)}>
      <QuoteSync />
      <ThemePreferenceProvider fontsReady={fontsReady} inter={fontsLoaded}>
        <MonthProvider>
          <Stack>
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Inicio' }} />
            <Stack.Screen name="gasto" options={{ presentation: 'modal', title: 'Gasto' }} />
            <Stack.Screen name="ajustes" options={{ title: 'Ajustes' }} />
            <Stack.Screen name="ahorro" options={{ headerShown: false, title: 'Ahorro' }} />
            <Stack.Screen name="inversion" options={{ headerShown: false, title: 'Inversión' }} />
          </Stack>
        </MonthProvider>
      </ThemePreferenceProvider>
    </SQLiteProvider>
  );
}
