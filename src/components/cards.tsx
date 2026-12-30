import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Button, IconButton, Text } from 'react-native-paper';
import { inkOn } from '@/src/lib/contrast';
import { SPACE } from '@/src/lib/layout';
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
      <MaterialCommunityIcons name={icon as IconName} size={20} color={ink} />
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
          <FitText size={20} style={[figure, { textAlign: 'right', color: amountColor ?? colors.onSurface }]}>{amount}</FitText>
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

/** Una sola tarjeta por sección; las filas se separan con un divisor fino. */
export function GroupedCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useAppTheme();
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.group, { backgroundColor: colors.elevation.level1, borderColor: colors.outlineVariant }, style]}>
      {items.map((child, i) => (
        <Fragment key={i}>
          {i > 0 ? <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

export function ListRow({
  title,
  subtitle,
  amount,
  amountColor,
  leading,
  trailing,
  footer,
  onPress,
  accessibilityLabel,
  accessibilityRole = 'button',
  accessibilityState,
  twoLine = false,
}: {
  title: string;
  subtitle?: string;
  amount?: string;
  amountColor?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  footer?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'none';
  accessibilityState?: { selected?: boolean; expanded?: boolean; checked?: boolean; disabled?: boolean };
  twoLine?: boolean;
}) {
  const { colors } = useAppTheme();
  const figure = useFigureStyle();
  const label = accessibilityLabel ?? [title, subtitle, amount].filter(Boolean).join('. ');
  const minHeight = twoLine || subtitle || footer ? 56 : 48;
  const body = (
    <View style={[styles.row, { minHeight }]}>
      {leading}
      <View style={styles.cardText}>
        <Text variant="titleMedium" allowFontScaling>{title}</Text>
        {subtitle ? (
          <Text variant="bodyMedium" allowFontScaling style={{ color: colors.onSurfaceVariant }}>{subtitle}</Text>
        ) : null}
        {footer}
      </View>
      {amount ? (
        <View style={styles.rowAmount}>
          <FitText size={18} style={[figure, { textAlign: 'right', color: amountColor ?? colors.onSurface }]}>{amount}</FitText>
        </View>
      ) : null}
      {trailing}
    </View>
  );
  if (!onPress) return <View>{body}</View>;
  return (
    <Pressable
      accessibilityRole={accessibilityRole === 'none' ? undefined : accessibilityRole}
      accessibilityLabel={label}
      accessibilityState={accessibilityState}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      {body}
    </Pressable>
  );
}

export function IconAction({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <IconButton
      icon={icon}
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      size={22}
      style={styles.iconBtn}
    />
  );
}

export function SectionHeader({
  title,
  amount,
  actionIcon,
  actionLabel,
  onAction,
  actionDisabled,
  extraIcon,
  extraLabel,
  onExtra,
}: {
  title: string;
  amount?: string;
  actionIcon?: IconName;
  actionLabel?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
  extraIcon?: IconName;
  extraLabel?: string;
  onExtra?: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.section}>
      <Text variant="titleMedium" allowFontScaling style={styles.sectionTitle}>{title}</Text>
      {amount ? (
        <Text variant="titleMedium" allowFontScaling style={{ color: colors.onSurface }}>{amount}</Text>
      ) : null}
      {actionIcon && actionLabel && onAction ? (
        <IconAction icon={actionIcon} label={actionLabel} onPress={onAction} disabled={actionDisabled} />
      ) : null}
      {extraIcon && extraLabel && onExtra ? (
        <IconAction icon={extraIcon} label={extraLabel} onPress={onExtra} />
      ) : null}
    </View>
  );
}

export function ExpandToggle({
  label,
  expanded,
  onPress,
}: {
  label: string;
  expanded: boolean;
  onPress: () => void;
}) {
  return (
    <Button
      onPress={onPress}
      contentStyle={tapContent}
      accessibilityLabel={label}
      accessibilityState={{ expanded }}
      icon={expanded ? 'chevron-up' : 'chevron-down'}
    >
      {label}
    </Button>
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
      <MaterialCommunityIcons name={icon} size={28} color={colors.onSurfaceVariant} />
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
export function SettingsCard({
  icon,
  title,
  children,
  collapsed,
  onToggle,
  summary,
}: {
  icon: IconName;
  title: string;
  children: ReactNode;
  collapsed?: boolean;
  onToggle?: () => void;
  summary?: string;
}) {
  const { colors } = useAppTheme();
  const collapsible = onToggle !== undefined;
  const open = !collapsed;
  const head = (
    <View style={styles.settingsHead}>
      <MaterialCommunityIcons name={icon} size={22} color={colors.primary} />
      <View style={styles.cardText}>
        <Text variant="titleMedium" allowFontScaling>{title}</Text>
        {collapsible && !open && summary ? (
          <Text variant="bodyMedium" allowFontScaling style={{ color: colors.onSurfaceVariant }}>{summary}</Text>
        ) : null}
      </View>
      {collapsible ? (
        <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={24} color={colors.onSurfaceVariant} />
      ) : null}
    </View>
  );
  return (
    <View style={[styles.settingsCard, { backgroundColor: colors.elevation.level1, borderColor: colors.outlineVariant }]}>
      {collapsible ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityState={{ expanded: open }}
          onPress={onToggle}
          style={styles.settingsToggle}
        >
          {head}
        </Pressable>
      ) : (
        head
      )}
      {open ? <View style={styles.settingsBody}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  signed: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  signedFill: { width: '100%' },
  signedText: { flex: 1, minWidth: 0 },
  card: { borderWidth: 1, borderRadius: 14, padding: SPACE.cardPad, marginBottom: SPACE.cardGap, minHeight: 48 },
  cardBody: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardText: { flex: 1, minWidth: 0, gap: 2 },
  amount: { width: '42%' },
  pressed: { opacity: 0.88 },
  group: { borderWidth: 1, borderRadius: 14, overflow: 'hidden', marginBottom: SPACE.cardGap },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: SPACE.rowPadH },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: SPACE.rowPadV,
    paddingHorizontal: SPACE.rowPadH,
  },
  rowAmount: { maxWidth: '46%', minWidth: 96, flexShrink: 1 },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 8 },
  center: { textAlign: 'center' },
  cta: { marginTop: 4, alignSelf: 'stretch' },
  settingsCard: { borderWidth: 1, borderRadius: 14, padding: SPACE.cardPad, minHeight: 48 },
  settingsHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  settingsToggle: { minHeight: 48, justifyContent: 'center' },
  settingsBody: { marginTop: 8, gap: 8 },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: SPACE.sectionTop,
    marginBottom: SPACE.sectionBottom,
    minHeight: 48,
  },
  sectionTitle: { flex: 1, minWidth: 0 },
  iconBtn: { margin: 0, minWidth: 48, minHeight: 48 },
});
