import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppTheme } from '@/src/theme';
import { font } from '@/src/typography';
import { useThemePreference } from '@/src/components/ThemePreference';

type Icon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export type SegmentedOption<T extends string> = {
  value: T;
  label: string;
  icon: Icon;
  a11y: string;
};

/** Subpestañas con icono, check y peso de fuente además del color. Objetivos 48 dp. */
export function SegmentedTabs<T extends string>({
  value,
  onChange,
  options,
  accessibilityLabel,
}: {
  value: T;
  onChange: (next: T) => void;
  options: SegmentedOption<T>[];
  accessibilityLabel: string;
}) {
  const { colors } = useAppTheme();
  const { inter } = useThemePreference();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} style={styles.row}>
      {options.map((o) => {
        const selected = value === o.value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityLabel={o.a11y}
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={[
              styles.opt,
              {
                backgroundColor: selected ? colors.primaryContainer : colors.elevation.level1,
                borderColor: selected ? colors.primary : colors.outlineVariant,
                borderWidth: selected ? 2 : 1,
              },
            ]}
          >
            <MaterialCommunityIcons
              name={o.icon}
              size={20}
              color={selected ? colors.onPrimaryContainer : colors.onSurface}
            />
            <Text
              variant="labelLarge"
              allowFontScaling
              numberOfLines={2}
              style={{
                color: selected ? colors.onPrimaryContainer : colors.onSurface,
                fontFamily: inter ? (selected ? font.bold : font.medium) : undefined,
                fontWeight: inter ? '400' : selected ? '700' : '500',
                textAlign: 'center',
              }}
            >
              {selected ? `✓ ${o.label}` : o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginHorizontal: 16, marginTop: 12 },
  opt: {
    flex: 1,
    minHeight: 48,
    minWidth: 48,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
});
