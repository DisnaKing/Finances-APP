import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { ICON_CHOICES, SEEDED_CATEGORIES } from '@/src/lib/categoryStyle';
import { inkOn } from '@/src/lib/contrast';
import { useAppTheme } from '@/src/theme';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const SWATCHES = SEEDED_CATEGORIES.map((c) => ({ color: c.color, name: c.colorName }));

/** Selector de color e icono de una categoría. Cada muestra dice su nombre, no solo el color. */
export function CategoryPicker({
  color,
  icon,
  onColor,
  onIcon,
}: {
  color: string;
  icon: string;
  onColor: (color: string) => void;
  onIcon: (icon: string) => void;
}) {
  const { colors } = useAppTheme();
  const swatches = SWATCHES.some((s) => s.color === color) ? SWATCHES : [{ color, name: 'Actual' }, ...SWATCHES];
  const icons = ICON_CHOICES.some((i) => i.icon === icon) ? ICON_CHOICES : [{ icon, label: 'Actual' }, ...ICON_CHOICES];
  return (
    <View style={styles.wrap}>
      <Text variant="labelLarge" allowFontScaling>Color</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Color de la categoría" style={styles.grid}>
        {swatches.map((s) => {
          const selected = s.color === color;
          return (
            <Pressable
              key={s.color}
              accessibilityRole="radio"
              accessibilityLabel={s.name}
              accessibilityState={{ selected, checked: selected }}
              onPress={() => onColor(s.color)}
              style={[styles.swatch, { backgroundColor: s.color, borderColor: selected ? colors.onSurface : 'transparent' }]}
            >
              {selected ? <MaterialCommunityIcons name="check" size={22} color={inkOn(s.color)} /> : null}
            </Pressable>
          );
        })}
      </View>
      <Text variant="labelLarge" allowFontScaling>Icono</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Icono de la categoría" style={styles.grid}>
        {icons.map((i) => {
          const selected = i.icon === icon;
          return (
            <Pressable
              key={i.icon}
              accessibilityRole="radio"
              accessibilityLabel={i.label}
              accessibilityState={{ selected, checked: selected }}
              onPress={() => onIcon(i.icon)}
              style={[
                styles.icon,
                {
                  backgroundColor: selected ? colors.primaryContainer : colors.elevation.level2,
                  borderColor: selected ? colors.primary : colors.outlineVariant,
                },
              ]}
            >
              <MaterialCommunityIcons name={i.icon as IconName} size={22} color={selected ? colors.onPrimaryContainer : colors.onSurface} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginTop: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatch: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
