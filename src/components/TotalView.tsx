import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Dialog, HelperText, Portal, Text } from 'react-native-paper';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { AmountField } from '@/src/components/AmountField';
import { EmptyState, GroupedCard, ListRow, SectionHeader, tapContent } from '@/src/components/cards';
import { PeriodChart, type ChartPoint, type ChartSeries } from '@/src/components/PeriodChart';
import { FitText, HeroCard, HeroStat, useFigureStyle } from '@/src/components/ui';
import { SPACE } from '@/src/lib/layout';
import { useMeasuredSingleColumn } from '@/src/components/useLayout';
import { useGuard } from '@/src/components/useGuard';
import { useKeyboardHeight } from '@/src/components/useKeyboardHeight';
import * as q from '@/src/db/queries';
import { onQuotesUpdated } from '@/src/db/quotesSync';
import {
  accruedInterest,
  bankBalance,
  calibrateBankInitial,
  grandTotal,
  investmentsTotal,
  monthSummary,
  patrimonioAsOf,
  patrimonioTotal,
  savingsTotal,
  yearSummary,
  type Totals,
} from '@/src/lib/calc';
import { CHART_PATRIMONIO } from '@/src/lib/categoryStyle';
import { defaultPointIndex } from '@/src/lib/charts';
import { centsToInput, formatMoney, formatSignedMoney, parseAmount } from '@/src/lib/money';
import { today } from '@/src/lib/month';
import { toneColor, useAppTheme } from '@/src/theme';

const parse = (t: string) => (t.trim() === '' ? 0 : parseAmount(t)); // vacío = 0

function BankBalanceDialog(p: { current: number; onClose: (changed: boolean) => void }) {
  const db = useSQLiteContext();
  const [value, setValue] = useState(centsToInput(p.current));
  const [busy, run] = useGuard();
  const kb = useKeyboardHeight();
  const n = parse(value);
  const ok = n !== null && !busy;
  const save = () => {
    if (!ok) return;
    return run(async () => {
      const remaining = await q.accumulatedRemaining(db);
      await q.setBankInitial(db, calibrateBankInitial(n, remaining));
      p.onClose(true);
    }, true);
  };
  return (
    <Dialog visible onDismiss={() => p.onClose(false)} style={{ marginBottom: kb }}>
      <Dialog.Title>Saldo actual del banco</Dialog.Title>
      <Dialog.ScrollArea>
        <ScrollView keyboardShouldPersistTaps="handled">
          <AmountField label="Saldo actual del banco" value={value} onChange={setValue} signed />
          <HelperText type="info">
            Escribe el saldo que tienes hoy en el banco. A partir de ahora se actualizará solo con tus movimientos.
          </HelperText>
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        <Button onPress={() => p.onClose(false)} contentStyle={tapContent}>Cancelar</Button>
        <Button onPress={save} disabled={!ok} contentStyle={tapContent}>Guardar</Button>
      </Dialog.Actions>
    </Dialog>
  );
}

type YearRow = { year: number; t: Totals; patrimonio: number | null };

/** Totales de toda la vida de la app: patrimonio, gráfico y una tarjeta por año. */
export function TotalView() {
  const db = useSQLiteContext();
  const c = useAppTheme().colors;
  const figure = useFigureStyle();
  const { single, onLayout } = useMeasuredSingleColumn();
  const [cur, setCur] = useState('€');
  const [years, setYears] = useState<YearRow[] | null>(null);
  const [savings, setSavings] = useState(0);
  const [investments, setInvestments] = useState(0);
  const [bankInitial, setBankInitial] = useState(0);
  const [editBank, setEditBank] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const [range, st, goals, invs, ctx] = await Promise.all([
        q.dataYears(db),
        q.getSettings(db),
        q.listGoals(db),
        q.listInvestments(db),
        q.patrimonioContext(db),
      ]);
      const out: YearRow[] = [];
      const asOf = today();
      const nowY = Number(asOf.slice(0, 4));
      if (range) {
        for (let y = range[0]; y <= range[1]; y++) {
          const t = yearSummary((await q.yearInputs(db, y)).map(monthSummary)).total;
          if (!Object.values(t).some((v) => v !== 0)) continue;
          const month = y < nowY ? `${y}-12` : y > nowY ? null : asOf.slice(0, 7);
          const patrimonio = month ? (patrimonioAsOf(month, asOf, ctx)?.total ?? null) : null;
          out.push({ year: y, t, patrimonio });
        }
      }
      const acc: Record<number, number> = {};
      const now = today();
      for (const g of goals) {
        if (g.interest_rate <= 0) continue;
        acc[g.id] = accruedInterest(g.interest_rate, g.initial, await q.goalContribs(db, g.id), now, g.start_date);
      }
      if (n !== seq.current) return;
      setYears(out);
      setCur(st.currency);
      setBankInitial(st.bankInitial);
      setSavings(savingsTotal(goals, acc));
      setInvestments(investmentsTotal(invs));
      const idx = defaultPointIndex(out.length, out.length - 1);
      setSelected(out[idx] ? String(out[idx].year) : null);
    } catch (err) {
      console.error(err);
    }
  }, [db]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => onQuotesUpdated(load), [load]);

  const m = (x: number) => formatMoney(x, cur);
  const total = grandTotal((years ?? []).map((y) => y.t));
  const bank = bankBalance(bankInitial, total.remaining);
  const patrimonio = patrimonioTotal(savings, investments, bank);
  const cards: { label: string; value: number }[] = [
    { label: 'Ingresos', value: total.income },
    { label: 'Gastado', value: total.spent },
    { label: 'Ahorrado', value: total.saved },
    { label: 'Invertido', value: total.invested },
    { label: 'Deuda pagada', value: total.debtPaid },
  ];
  const series: ChartSeries[] = [
    { key: 'income', label: 'Ingresos', color: c.primary },
    { key: 'spent', label: 'Gastado', color: c.tertiary },
    { key: 'remaining', label: 'Restante', color: (n) => toneColor(n, c), signed: true },
    { key: 'patrimonio', label: 'Patrimonio a coste', color: CHART_PATRIMONIO, signed: true },
  ];
  const points: ChartPoint[] = (years ?? []).map((y) => ({
    id: String(y.year),
    label: String(y.year),
    fullLabel: String(y.year),
    values: { income: y.t.income, spent: y.t.spent, remaining: y.t.remaining, patrimonio: y.patrimonio },
  }));

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        {years !== null && (
          <>
            <HeroCard>
              <View style={styles.heroHead}>
                <Text variant="labelMedium" allowFontScaling style={{ color: c.onHeroMuted }}>Patrimonio total</Text>
                <FitText size={26} style={[figure, { color: toneColor(patrimonio, c, true) }]}>
                  {formatSignedMoney(patrimonio, cur)}
                </FitText>
              </View>
              <View style={styles.breakdown}>
                <HeroStat label="Ahorros" value={m(savings)} />
                <HeroStat label="Inversiones" value={m(investments)} end />
              </View>
              <View style={styles.bankRow}>
                <View style={styles.bankText}>
                  <Text variant="labelMedium" allowFontScaling style={{ color: c.onHeroMuted }}>Cuenta del banco</Text>
                  <FitText size={20} style={[figure, { color: bank < 0 ? c.heroError : c.onHero }]}>{formatSignedMoney(bank, cur)}</FitText>
                </View>
                <Button
                  compact
                  textColor={c.heroAccent}
                  accessibilityLabel="Editar saldo actual del banco"
                  onPress={() => setEditBank(true)}
                  contentStyle={tapContent}
                >
                  Editar
                </Button>
              </View>
            </HeroCard>

            {years.length === 0 && (
              <EmptyState
                icon="chart-bar"
                title="Todavía no hay totales"
                message="En cuanto haya movimientos, verás la evolución y una tarjeta por año."
                actionLabel="Añadir gasto"
                onAction={() => router.navigate('/gasto')}
              />
            )}
            {years.length > 0 && (
              <>
                <View onLayout={onLayout} style={[styles.grid, styles.section, single && styles.gridSingle]}>
                  {cards.map((k) => (
                    <Card key={k.label} mode="outlined" style={[styles.card, single ? styles.cardSingle : styles.cardHalf, { backgroundColor: c.elevation.level1, borderColor: c.outlineVariant }]}>
                      <Card.Content>
                        <Text variant="labelMedium" allowFontScaling style={{ color: c.onSurfaceVariant }}>{k.label}</Text>
                        <FitText size={18} style={figure}>{m(k.value)}</FitText>
                      </Card.Content>
                    </Card>
                  ))}
                  <HeroCard style={[styles.card, single ? styles.cardSingle : styles.cardHalf]}>
                    <Text variant="labelMedium" allowFontScaling style={{ color: c.onHeroMuted }}>Restante</Text>
                    <FitText size={18} style={[figure, { color: toneColor(total.remaining, c, true) }]}>
                      {formatSignedMoney(total.remaining, cur)}
                    </FitText>
                  </HeroCard>
                </View>

                <SectionHeader title="Evolución" />
                <PeriodChart
                  points={points}
                  series={series}
                  currency={cur}
                  selected={selected}
                  onSelect={setSelected}
                  note="Cada serie tiene su propia escala. El patrimonio del gráfico es a coste y puede diferir del patrimonio total de arriba, que usa el precio de hoy."
                />

                <SectionHeader title="Por año" />
                <GroupedCard>
                  {years.map((y) => (
                    <ListRow
                      key={y.year}
                      title={String(y.year)}
                      subtitle={`Ingresos ${m(y.t.income)} · Gastado ${m(y.t.spent)}`}
                      amount={formatSignedMoney(y.t.remaining, cur)}
                      amountColor={toneColor(y.t.remaining, c)}
                      accessibilityLabel={`Año ${y.year}. Restante ${formatSignedMoney(y.t.remaining, cur)}. Ingresos ${m(y.t.income)}. Gastado ${m(y.t.spent)}.`}
                    />
                  ))}
                  <ListRow
                    title="Total"
                    subtitle={`Ingresos ${m(total.income)} · Gastado ${m(total.spent)}`}
                    amount={formatSignedMoney(total.remaining, cur)}
                    amountColor={toneColor(total.remaining, c)}
                  />
                </GroupedCard>
              </>
            )}
          </>
        )}
      </ScrollView>
      <Portal>
        {editBank && (
          <BankBalanceDialog
            current={bank}
            onClose={(changed) => {
              setEditBank(false);
              if (changed) load();
            }}
          />
        )}
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: SPACE.screen, paddingBottom: SPACE.scrollBottom },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, width: '100%' },
  gridSingle: { flexDirection: 'column' },
  card: { minWidth: 0 },
  cardHalf: { width: '48%', flexGrow: 1, maxWidth: '100%' },
  cardSingle: { width: '100%' },
  title: { marginTop: SPACE.sectionTop, marginBottom: 8 },
  section: { marginTop: SPACE.cardGap },
  heroHead: { gap: 2 },
  breakdown: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 8 },
  bankRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 },
  bankText: { flex: 1 },
});
