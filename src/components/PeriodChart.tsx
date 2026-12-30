import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, IconButton, Portal, Text } from 'react-native-paper';
import { CHART_PATRIMONIO } from '@/src/lib/categoryStyle';
import { CHART_HEIGHT, axisMax, barHeight } from '@/src/lib/charts';
import { SPACE } from '@/src/lib/layout';
import { formatMoney, formatSignedMoney } from '@/src/lib/money';
import { useAppTheme } from '@/src/theme';
import { SignedFigure, tapContent } from '@/src/components/cards';
import { useMeasuredSingleColumn } from '@/src/components/useLayout';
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
  const { single, onLayout } = useMeasuredSingleColumn();
  const [info, setInfo] = useState(false);
  const point = points.find((p) => p.id === selected) ?? points[0];
  const signKey = series.find((s) => s.signed)?.key;
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const ids = points.map((p) => p.id).join('|');
  const scrollToSelected = () => {
    const i = points.findIndex((p) => p.id === (selected ?? points[0]?.id));
    if (i < 0) return;
    scrollRef.current?.scrollTo({ x: Math.max(0, i * 72 - 24), animated: false });
  };
  // Cada serie escala contra su propio máximo: el patrimonio no aplasta un gasto pequeño.
  const maxOf = (key: string) => axisMax(points.map((p) => p.values[key]));

  useEffect(() => {
    scrollToSelected();
  }, [selected, ids]);

  return (
    <View style={styles.wrap}>
      {point ? (
        <View
          accessibilityLiveRegion="polite"
          style={[styles.summary, { backgroundColor: colors.elevation.level1, borderColor: colors.outlineVariant }]}
        >
          <View style={styles.head}>
            <Text variant="titleMedium" allowFontScaling style={styles.flex}>{point.fullLabel}</Text>
            {note ? (
              <IconButton
                icon="information-outline"
                accessibilityLabel="Información del gráfico"
                onPress={() => setInfo(true)}
                size={22}
                style={styles.iconBtn}
              />
            ) : null}
            {onOpen && openLabel ? (
              <Button mode="contained" compact onPress={() => onOpen(point.id)} contentStyle={tapContent} accessibilityLabel={openLabel}>
                {openLabel}
              </Button>
            ) : null}
          </View>
          <View onLayout={onLayout} style={[styles.grid, single && styles.gridSingle]}>
            {series.map((s) => {
              const value = point.values[s.key] ?? null;
              return (
                <View key={s.key} style={[styles.cell, single ? styles.cellSingle : styles.cellHalf]}>
                  <Text variant="labelMedium" allowFontScaling style={{ color: colors.onSurfaceVariant }}>{s.label}</Text>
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
          </View>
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

      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        onLayout={scrollToSelected}
        onContentSizeChange={scrollToSelected}
      >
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
      {note ? (
        <Portal>
          <Dialog visible={info} onDismiss={() => setInfo(false)}>
            <Dialog.Title>Sobre el gráfico</Dialog.Title>
            <Dialog.Content>
              <Text variant="bodyMedium" allowFontScaling>{note}</Text>
            </Dialog.Content>
            <Dialog.Actions>
              <Button onPress={() => setInfo(false)} contentStyle={tapContent} accessibilityLabel="Cerrar información del gráfico">Cerrar</Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>
      ) : null}
    </View>
  );
}

export { CHART_PATRIMONIO };

const styles = StyleSheet.create({
  wrap: { gap: 8, width: '100%' },
  summary: { borderWidth: 1, borderRadius: 14, padding: SPACE.cardPad, gap: 8, width: '100%' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48 },
  flex: { flex: 1, minWidth: 0 },
  iconBtn: { margin: 0, minWidth: 48, minHeight: 48 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, width: '100%' },
  gridSingle: { flexDirection: 'column' },
  cell: { minWidth: 0, minHeight: 48, justifyContent: 'center', gap: 2 },
  cellHalf: { width: '48%', flexGrow: 1, maxWidth: '100%' },
  cellSingle: { width: '100%' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28 },
  swatch: { width: 12, height: 12, borderRadius: 4 },
  scroll: { flexGrow: 1, paddingBottom: 4 },
  row: { flexDirection: 'row', flexGrow: 1, alignItems: 'flex-end', minWidth: '100%', gap: 4 },
  col: { flex: 1, minWidth: 64, minHeight: 48, alignItems: 'center', justifyContent: 'flex-end', borderRadius: 10, paddingHorizontal: 4, paddingVertical: 4 },
  bars: { height: CHART_HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  bar: { width: 12, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderWidth: 1 },
  barGap: { width: 12 },
  month: { textAlign: 'center', marginTop: 2 },
  sign: { fontSize: 14, lineHeight: 18, minHeight: 18 },
});
