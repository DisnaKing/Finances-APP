import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { IconButton, Text } from 'react-native-paper';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMonth } from '@/src/components/MonthContext';
import { EmptyState, ExpandToggle, GroupedCard, ListRow, SectionHeader } from '@/src/components/cards';
import { PeriodChart, type ChartPoint, type ChartSeries } from '@/src/components/PeriodChart';
import * as q from '@/src/db/queries';
import { monthSummary, yearSummary, type YearRow } from '@/src/lib/calc';
import { CHART_PATRIMONIO } from '@/src/lib/categoryStyle';
import { defaultPointIndex } from '@/src/lib/charts';
import { SPACE, hiddenAnnualCount, visibleAnnualMonths } from '@/src/lib/layout';
import { formatMoney, formatSignedMoney } from '@/src/lib/money';
import { currentMonth, monthName, today } from '@/src/lib/month';
import { toneColor, useAppTheme } from '@/src/theme';
import { tabularNums } from '@/src/typography';

const keyOf = (year: number, mo: number) => `${year}-${String(mo).padStart(2, '0')}`;

type Point = YearRow & { id: string; patrimonio: number | null };

export function AnnualView() {
  const db = useSQLiteContext();
  const c = useAppTheme().colors;
  const { setMonth } = useMonth();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [cur, setCur] = useState('€');
  const [rows, setRows] = useState<Point[] | null>(null);
  const [total, setTotal] = useState<Omit<YearRow, 'month'> | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);

  const load = useCallback(async () => {
    try {
      const asOf = today();
      const [inputs, st, patrimonio] = await Promise.all([q.yearInputs(db, year), q.getSettings(db), q.yearPatrimonio(db, year, asOf)]);
      const summary = yearSummary(inputs.map(monthSummary));
      const next = summary.rows.map((r, i) => ({ ...r, id: keyOf(year, r.month), patrimonio: patrimonio[i] ?? null }));
      setRows(next);
      setTotal(summary.total);
      setCur(st.currency);
      const prefer = currentMonth().startsWith(`${year}-`) ? currentMonth() : null;
      const idx = defaultPointIndex(next.length, prefer ? next.findIndex((r) => r.id === prefer) : null);
      setSelected(next[idx]?.id ?? null);
    } catch (err) {
      console.error(err);
    }
  }, [db, year]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const m = (x: number) => formatMoney(x, cur);
  const open = (monthKey: string) => {
    setMonth(monthKey);
    router.navigate('/');
  };
  const series: ChartSeries[] = [
    { key: 'income', label: 'Ingresos', color: c.primary },
    { key: 'spent', label: 'Gastado', color: c.tertiary },
    { key: 'remaining', label: 'Restante', color: (n) => toneColor(n, c), signed: true },
    { key: 'patrimonio', label: 'Patrimonio a coste', color: CHART_PATRIMONIO, signed: true },
  ];
  const points: ChartPoint[] = (rows ?? []).map((r) => ({
    id: r.id,
    label: monthName(r.id).slice(0, 3),
    fullLabel: monthName(r.id),
    values: { income: r.income, spent: r.spent, remaining: r.remaining, patrimonio: r.patrimonio },
  }));
  const empty = rows !== null && rows.every((r) => r.income === 0 && r.spent === 0 && r.saved === 0 && r.invested === 0 && r.debtPaid === 0 && (r.patrimonio ?? 0) === 0);
  const now = currentMonth();
  const visible = rows ? visibleAnnualMonths(rows, showHidden, now) : [];
  const hidden = rows ? hiddenAnnualCount(rows, now) : 0;

  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={styles.content}>
      <View style={styles.sel}>
        <IconButton icon="chevron-left" accessibilityLabel="Año anterior" onPress={() => setYear(year - 1)} />
        <Pressable
          onPress={() => setYear(new Date().getFullYear())}
          accessibilityRole="button"
          accessibilityLabel={`${year}, ir al año actual`}
          style={styles.year}
        >
          <Text variant="titleMedium" allowFontScaling style={tabularNums}>{year}</Text>
        </Pressable>
        <IconButton icon="chevron-right" accessibilityLabel="Año siguiente" onPress={() => setYear(year + 1)} />
      </View>

      {rows !== null && empty && (
        <EmptyState
          icon="chart-bar"
          title="Este año no tiene movimientos"
          message="Cuando haya ingresos o gastos, verás el gráfico y una tarjeta por mes."
          actionLabel="Añadir gasto"
          onAction={() => router.navigate('/gasto')}
        />
      )}

      {rows !== null && !empty && (
        <>
          <PeriodChart
            points={points}
            series={series}
            currency={cur}
            selected={selected}
            onSelect={setSelected}
            onOpen={open}
            openLabel="Abrir este mes"
            note="Cada serie tiene su propia escala. El patrimonio suma ahorros, inversiones a coste (el inicial, desde la primera aportación o desde hoy) y la cuenta del banco."
          />

          <SectionHeader title="Mes a mes" />
          <GroupedCard>
            {visible.map((r) => (
              <ListRow
                key={r.id}
                title={monthName(r.id)}
                subtitle={`Ingresos ${m(r.income)} · Gastado ${m(r.spent)}`}
                amount={formatSignedMoney(r.remaining, cur)}
                amountColor={toneColor(r.remaining, c)}
                accessibilityLabel={`${monthName(r.id)}. Restante ${formatSignedMoney(r.remaining, cur)}. Ingresos ${m(r.income)}. Gastado ${m(r.spent)}.`}
                onPress={() => open(r.id)}
              />
            ))}
            {total ? (
              <ListRow
                title="Total del año"
                subtitle={`Ingresos ${m(total.income)} · Gastado ${m(total.spent)}`}
                amount={formatSignedMoney(total.remaining, cur)}
                amountColor={toneColor(total.remaining, c)}
              />
            ) : null}
          </GroupedCard>
          {hidden > 0 ? (
            <ExpandToggle
              expanded={showHidden}
              onPress={() => setShowHidden((v) => !v)}
              label={showHidden ? 'Ocultar meses vacíos' : `Mostrar meses vacíos (${hidden})`}
            />
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: SPACE.screen, paddingBottom: SPACE.scrollBottom },
  sel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  year: { minHeight: 48, minWidth: 48, justifyContent: 'center', paddingHorizontal: 12 },
});
