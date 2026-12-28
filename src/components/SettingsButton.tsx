import { router } from 'expo-router';
import { IconButton } from 'react-native-paper';
import { useAppTheme } from '@/src/theme';

/** Engranaje persistente del encabezado: abre Ajustes. Objetivo táctil 48×48. */
export function SettingsButton() {
  const { colors } = useAppTheme();
  return (
    <IconButton
      icon="cog-outline"
      size={24}
      iconColor={colors.onBackground}
      accessibilityLabel="Ajustes"
      accessibilityRole="button"
      onPress={() => router.push('/ajustes')}
      style={{ margin: 0, width: 48, height: 48 }}
    />
  );
}
