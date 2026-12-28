import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { inkOn } from '@/src/lib/contrast';
import { formatSignedMoney } from '@/src/lib/money';
import { toneColor, useAppTheme } from '@/src/theme';
import { FitText, useFigureStyle } from '@/src/components/ui';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export const tapContent = { minHeight: 48 };

/** Insignia de color con icono en tinta contrastada. Decorativa: el texto de al lado dice qué es. */
export function CategoryBadge({ icon, color }: { icon: string; color: string }) {
  const ink = inkOn(color);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.badge, { backgroundColor: color }]}
    >
      <MaterialCommunityIcons name={icon as IconName} size={22} color={ink} />
    </View>
  );
}

/** Importe con signo e icono. El color no es el único indicador. */
export function SignedFigure({
  cents,
  currency,
  onHero = false,
  size = 16,
  fill = false,
}: {
  cents: number;
  currency: string;
  onHero?: boolean;
  size?: number;
  /** Ocupa el ancho del padre y encoge la cifra si no cabe. */
  fill?: boolean;
}) {
  const { colors } = useAppTheme();
  const figure = useFigureStyle();
  const color = toneColor(cents, colors, onHero);
  const icon = cents > 0 ? 'trending-up' : cents < 0 ? 'trending-down' : 'minus';
  const label = cents > 0 ? 'sube' : cents < 0 ? 'baja' : 'sin cambio';
  const text = formatSignedMoney(cents, currency);
  return (
    <View style={[styles.signed, fill && styles.signedFill]} accessibilityLabel={`${label}, ${text}`}>
      <MaterialCommunityIcons name={icon} size={Math.min(28, size + 2)} color={color} />
      {fill ? (
        <View style={styles.signedText}>
          <FitText size={size} style={[figure, { color }]}>{text}</FitText>
        </View>
      ) : (
        <Text allowFontScaling style={[figure, { color, fontSize: size, lineHeight: Math.round(size * 1.35) }]}>{text}</Text>
      )}
    </View>
  );
}

export function FinCard({
  title,
  amount,
  summary,
  onPress,
  accessibilityLabel,
  leading,
  footer,
  amountColor,
  style,
}: {
  title: string;
  amount?: string;
  summary?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  leading?: ReactNode;
  footer?: ReactNode;
  amountColor?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  const figure = useFigureStyle();
  const label = accessibilityLabel ?? [title, amount, summary].filter(Boolean).join('. ');
  const body = (
    <View style={styles.cardBody}>
      {leading}
      <View style={styles.cardText}>
        <Text variant="titleMedium" allowFontScaling>{title}</Text>
        {summary ? (
          <Text variant="bodyMedium" allowFontScaling style={{ color: colors.onSurfaceVariant }}>{summary}</Text>
        ) : null}
        {footer}
      </View>
      {amount ? (
        <View style={styles.amount}>
          <FitText size={22} style={[figure, { textAlign: 'right', color: amountColor ?? colors.onSurface }]}>{amount}</FitText>
        </View>
      ) : null}
    </View>
  );
  const shell = [styles.card, { backgroundColor: colors.elevation.level1, borderColor: colors.outlineVariant }, style];
  if (!onPress) return <View style={shell}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [...shell, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon: IconName;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.empty} accessibilityRole="summary">
      <MaterialCommunityIcons name={icon} size={40} color={colors.onSurfaceVariant} />
      <Text variant="titleMedium" allowFontScaling style={styles.center}>{title}</Text>
      <Text variant="bodyMedium" allowFontScaling style={[styles.center, { color: colors.onSurfaceVariant }]}>{message}</Text>
      {actionLabel && onAction ? (
        <Button
          mode="contained"
          onPress={onAction}
          style={styles.cta}
          contentStyle={tapContent}
          accessibilityLabel={actionLabel}
        >
          {actionLabel}
        </Button>
      ) : null}
    </View>
  );
}

/** Tarjeta de ajustes: título con icono y el contenido de la sección. */
export function SettingsCard({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.elevation.level1, borderColor: colors.outlineVariant }]}>
      <View style={styles.settingsHead}>
        <MaterialCommunityIcons name={icon} size={22} color={colors.primary} />
        <Text variant="titleMedium" allowFontScaling>{title}</Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  signed: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  signedFill: { width: '100%' },
  signedText: { flex: 1, minWidth: 0 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10, minHeight: 48 },
  cardBody: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardText: { flex: 1, minWidth: 0, gap: 2 },
  amount: { width: '42%' },
  pressed: { opacity: 0.88 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 28, paddingHorizontal: 12 },
  center: { textAlign: 'center' },
  cta: { marginTop: 8, alignSelf: 'stretch' },
  settingsHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
});
