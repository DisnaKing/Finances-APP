import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useThemePreference } from '@/src/components/ThemePreference';
import { PALETTE_IDS, PALETTE_LABELS, paletteSwatches } from '@/src/lib/palette';
import { useAppTheme } from '@/src/theme';

/** Selector de paleta: muestras circulares, marca de selección y cambio al momento. */
export function PaletteSelector() {
  const { palette, setPalette, dark } = useThemePreference();
  const { colors } = useAppTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Paleta de color" style={styles.list}>
      <Text variant="labelLarge" allowFontScaling style={{ color: colors.onSurface }}>
        Paleta de color
      </Text>
      {PALETTE_IDS.map((id) => {
        const selected = palette === id;
        const meta = PALETTE_LABELS[id];
        const swatches = paletteSwatches(id, dark);
        return (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityLabel={meta.a11y}
            accessibilityState={{ selected, checked: selected }}
            aria-checked={selected}
            onPress={() => setPalette(id)}
            style={[
              styles.opt,
              {
                backgroundColor: selected ? colors.primaryContainer : colors.elevation.level1,
                borderColor: selected ? colors.primary : colors.outlineVariant,
                borderWidth: selected ? 2 : 1,
              },
            ]}
          >
            <View style={styles.swatches} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {swatches.map((color, i) => (
                <View
                  key={`${id}-${i}`}
                  style={[
                    styles.dot,
                    {
                      backgroundColor: color,
                      borderColor: colors.outline,
                    },
                  ]}
                />
              ))}
            </View>
            <Text
              variant="labelLarge"
              allowFontScaling
              style={[styles.label, { color: selected ? colors.onPrimaryContainer : colors.onSurface }]}
            >
              {meta.label}
            </Text>
            <Text
              variant="labelLarge"
              allowFontScaling
              style={[styles.check, { color: colors.onPrimaryContainer, opacity: selected ? 1 : 0 }]}
              accessibilityElementsHidden
              importantForAccessibility="no"
            >
              ✓
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8, marginTop: 12 },
  opt: {
    minHeight: 48,
    minWidth: 48,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  swatches: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1 },
  label: { flex: 1, minWidth: 0 },
  check: { width: 18, textAlign: 'center' },
});
