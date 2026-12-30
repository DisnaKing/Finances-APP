import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useThemePreference } from '@/src/components/ThemePreference';
import { useMeasuredSingleColumn } from '@/src/components/useLayout';
import { PALETTE_IDS, PALETTE_LABELS, paletteSwatches } from '@/src/lib/palette';
import { useAppTheme } from '@/src/theme';

/** Selector de paleta: muestras circulares, marca de selección y cambio al momento. */
export function PaletteSelector() {
  const { palette, setPalette, dark } = useThemePreference();
  const { colors } = useAppTheme();
  const { single, onLayout } = useMeasuredSingleColumn();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Paleta de color" style={styles.list}>
      <Text variant="labelLarge" allowFontScaling style={{ color: colors.onSurface }}>
        Paleta de color
      </Text>
      <View onLayout={onLayout} style={[styles.grid, single && styles.gridSingle]}>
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
                single ? styles.optSingle : styles.optHalf,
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
                {selected ? `✓ ${meta.label}` : meta.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8, marginTop: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, width: '100%' },
  gridSingle: { flexDirection: 'column' },
  opt: {
    minHeight: 48,
    minWidth: 48,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  optHalf: { width: '48%', flexGrow: 1, maxWidth: '100%' },
  optSingle: { flexDirection: 'row', alignItems: 'center' },
  swatches: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1 },
  label: { flexShrink: 1, minWidth: 0 },
});
