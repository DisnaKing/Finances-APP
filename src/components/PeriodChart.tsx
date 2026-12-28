import { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { CHART_PATRIMONIO } from '@/src/lib/categoryStyle';
import { CHART_HEIGHT, axisMax, barHeight } from '@/src/lib/charts';
import { formatMoney, formatSignedMoney } from '@/src/lib/money';
import { useAppTheme } from '@/src/theme';
import { SignedFigure, tapContent } from '@/src/components/cards';
import { tabularNums } from '@/src/typography';

export type ChartSeries = {
  key: string;
  label: string;
  color: string | ((value: number) => string);
  signed?: boolean;
};

export type ChartPoint = {
  id: string;
  label: string;
  fullLabel: string;
  values: Record<string, number | null>;
};

const moneyText = (value: number | null, signed: boolean | undefined, currency: string) => {
  if (value == null) return 'sin dato';
  return signed ? formatSignedMoney(value, currency) : formatMoney(value, currency);
};

const pointLabel = (point: ChartPoint, series: ChartSeries[], currency: string) =>
  [point.fullLabel, ...series.map((s) => `${s.label} ${moneyText(point.values[s.key] ?? null, s.signed, currency)}`)].join('. ');

/**
 * Barras anchas y pulsables. Tocar un periodo lo marca y enseña el resumen.
 * El signo del primer serie con signo se repite bajo el mes, además del color.
 */
export function PeriodChart({
  points,
  series,
  currency,
  selected,
  onSelect,
  onOpen,
  openLabel,
  note,
}: {
  points: ChartPoint[];
  series: ChartSeries[];
  currency: string;
  selected: string | null;
  onSelect: (id: string) => void;
  onOpen?: (id: string) => void;
  openLabel?: string;
  note?: string;
}) {
  const { colors } = useAppTheme();
  const point = points.find((p) => p.id === selected) ?? points[0];
  const signKey = series.find((s) => s.signed)?.key;
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const ids = points.map((p) => p.id).join('|');
  // Cada serie escala contra su propio máximo: el patrimonio no aplasta un gasto pequeño.
  const maxOf = (key: string) => axisMax(points.map((p) => p.values[key]));

  useEffect(() => {
    const i = points.findIndex((p) => p.id === (selected ?? points[0]?.id));
    if (i < 0) return;
    scrollRef.current?.scrollTo({ x: Math.max(0, i * 72 - 24), animated: false });
  }, [selected, ids]);

  return (
    <View style={styles.wrap}>
      {point ? (
        <View
          accessibilityLiveRegion="polite"
          style={[styles.summary, { backgroundColor: colors.elevation.level1, borderColor: colors.outlineVariant }]}
        >
          <Text variant="titleMedium" allowFontScaling>{point.fullLabel}</Text>
          {series.map((s) => {
            const value = point.values[s.key] ?? null;
            return (
              <View key={s.key} style={styles.line}>
                <Text variant="bodyMedium" allowFontScaling style={styles.flex}>{s.label}</Text>
                {value == null ? (
                  <Text variant="bodyMedium" allowFontScaling style={tabularNums}>—</Text>
                ) : s.signed ? (
                  <SignedFigure cents={value} currency={currency} />
                ) : (
                  <Text variant="bodyMedium" allowFontScaling style={tabularNums}>{formatMoney(value, currency)}</Text>
                )}
              </View>
            );
          })}
          {onOpen && openLabel ? (
            <Button mode="contained" onPress={() => onOpen(point.id)} contentStyle={tapContent} accessibilityLabel={openLabel}>
              {openLabel}
            </Button>
          ) : null}
        </View>
      ) : null}

      <View style={styles.legend}>
        {series.map((s) => {
          const swatch = typeof s.color === 'function' ? s.color(1) : s.color;
          return (
            <View key={s.key} style={styles.legendItem}>
              <View style={[styles.swatch, { backgroundColor: swatch }]} />
              <Text variant="labelMedium" allowFontScaling>{s.label}</Text>
            </View>
          );
        })}
      </View>

      <ScrollView ref={scrollRef} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.row}>
        {points.map((p) => {
          const on = p.id === point?.id;
          const signed = series.find((s) => s.key === signKey);
          const signValue = signKey ? (p.values[signKey] ?? null) : null;
          const sign = signValue == null ? '·' : signValue > 0 ? '+' : signValue < 0 ? '−' : '0';
          const signColor = signValue == null || signValue === 0 || !signed
            ? colors.onSurfaceVariant
            : typeof signed.color === 'function'
              ? signed.color(signValue)
              : signed.color;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={pointLabel(p, series, currency)}
              accessibilityState={{ selected: on }}
              onPress={() => onSelect(p.id)}
              style={[styles.col, { backgroundColor: on ? colors.secondaryContainer : 'transparent' }]}
            >
              <View style={styles.bars}>
                {series.map((s) => {
                  const value = p.values[s.key];
                  const h = value == null ? 0 : barHeight(value, maxOf(s.key));
                  const color = value == null ? 'transparent' : typeof s.color === 'function' ? s.color(value) : s.color;
                  if (h <= 0) return <View key={s.key} style={styles.barGap} />;
                  return <View key={s.key} style={[styles.bar, { height: h, backgroundColor: color, borderColor: colors.outlineVariant }]} />;
                })}
              </View>
              <Text variant="labelMedium" allowFontScaling numberOfLines={2} style={styles.month}>{p.label}</Text>
              <Text allowFontScaling style={[tabularNums, styles.sign, { color: signColor }]}>{sign}</Text>
            </Pressable>
          );
        })}
        </View>
      </ScrollView>
      {note ? <Text variant="bodySmall" allowFontScaling style={{ color: colors.onSurfaceVariant }}>{note}</Text> : null}
    </View>
  );
}

export { CHART_PATRIMONIO };

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  summary: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 8 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 32 },
  flex: { flex: 1 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  swatch: { width: 14, height: 14, borderRadius: 4 },
  scroll: { flexGrow: 1, paddingBottom: 4 },
  row: { flexDirection: 'row', flexGrow: 1, alignItems: 'flex-end', minWidth: '100%', gap: 4 },
  col: { flex: 1, minWidth: 64, minHeight: 48, alignItems: 'center', justifyContent: 'flex-end', borderRadius: 10, paddingHorizontal: 4, paddingVertical: 6 },
  bars: { height: CHART_HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  bar: { width: 14, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderWidth: 1 },
  barGap: { width: 14 },
  month: { textAlign: 'center', marginTop: 4 },
  sign: { fontSize: 14, lineHeight: 18, minHeight: 18 },
});
