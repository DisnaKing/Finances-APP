import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useThemePreference } from '@/src/components/ThemePreference';
import type { ThemePreference } from '@/src/lib/themePref';
import { useAppTheme } from '@/src/theme';

const OPTIONS: { value: ThemePreference; label: string; a11y: string }[] = [
  { value: 'system', label: 'Sistema', a11y: 'Tema del sistema' },
  { value: 'light', label: 'Claro', a11y: 'Tema claro' },
  { value: 'dark', label: 'Oscuro', a11y: 'Tema oscuro' },
];

/** Selector manual de tema: Sistema / Claro / Oscuro. El cambio se aplica al momento. */
export function ThemeSelector() {
  const { preference, setPreference } = useThemePreference();
  const { colors } = useAppTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Tema de la aplicación"
      style={styles.row}
    >
      {OPTIONS.map((o) => {
        const selected = preference === o.value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.a11y}
            accessibilityState={{ selected, checked: selected }}
            aria-checked={selected}
            onPress={() => setPreference(o.value)}
            style={[
              styles.opt,
              {
                backgroundColor: selected ? colors.primaryContainer : colors.elevation.level1,
                borderColor: selected ? colors.primary : colors.outlineVariant,
              },
            ]}
          >
            <View style={styles.inner}>
              <Text
                variant="labelLarge"
                style={[styles.check, { color: colors.onPrimaryContainer, opacity: selected ? 1 : 0 }]}
                accessibilityElementsHidden
                importantForAccessibility="no"
              >
                ✓
              </Text>
              <Text variant="labelLarge" allowFontScaling style={{ color: selected ? colors.onPrimaryContainer : colors.onSurface }}>
                {o.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  opt: {
    flex: 1,
    minHeight: 48,
    minWidth: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  check: { width: 16, textAlign: 'center' },
});
