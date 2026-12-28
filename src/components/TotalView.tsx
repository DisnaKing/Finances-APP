import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Dialog, HelperText, Portal, Text } from 'react-native-paper';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { AmountField } from '@/src/components/AmountField';
import { FitText, HeroCard, HeroStat, useFigureStyle } from '@/src/components/ui';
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
  patrimonioTotal,
  savingsTotal,
  yearSummary,
  type Totals,
} from '@/src/lib/calc';
import { centsToInput, formatMoney, formatSignedMoney, parseAmount } from '@/src/lib/money';
import { today } from '@/src/lib/month';
import { toneColor, useAppTheme } from '@/src/theme';
import { tabularNums } from '@/src/typography';

const COL_W = 92;
const HEAD = ['Año', 'Ingresos', 'Gastado', 'Ahorro+Inv.', 'Deuda', 'Restante'];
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
        <Button onPress={() => p.onClose(false)}>Cancelar</Button>
        <Button onPress={save} disabled={!ok}>Guardar</Button>
      </Dialog.Actions>
    </Dialog>
  );
}

/** Totales de toda la vida de la app: patrimonio, tarjetas con el acumulado y una fila por año. */
export function TotalView() {
  const db = useSQLiteContext();
  const c = useAppTheme().colors;
  const figure = useFigureStyle();
  const [cur, setCur] = useState('€');
  const [years, setYears] = useState<{ year: number; t: Totals }[] | null>(null);
  const [savings, setSavings] = useState(0);
  const [investments, setInvestments] = useState(0);
  const [bankInitial, setBankInitial] = useState(0);
  const [editBank, setEditBank] = useState(false);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const [range, st, goals, invs] = await Promise.all([
        q.dataYears(db),
        q.getSettings(db),
        q.listGoals(db),
        q.listInvestments(db),
      ]);
      const out: { year: number; t: Totals }[] = [];
      if (range) {
        for (let y = range[0]; y <= range[1]; y++) {
          const t = yearSummary((await q.yearInputs(db, y)).map(monthSummary)).total;
          if (Object.values(t).some((v) => v !== 0)) out.push({ year: y, t }); // años sin movimientos no aportan filas
        }
      }
      const acc: Record<number, number> = {};
      const now = today();
      for (const g of goals) {
        if (g.interest_rate <= 0) continue;
        acc[g.id] = accruedInterest(g.interest_rate, g.initial, await q.goalContribs(db, g.id), now, g.start_date);
      }
      if (n !== seq.current) return; // llegó otra carga más reciente
      setYears(out);
      setCur(st.currency);
      setBankInitial(st.bankInitial);
      setSavings(savingsTotal(goals, acc));
      setInvestments(investmentsTotal(invs));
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
  // El color va siempre explícito: `color: undefined` pisaría el del tema y el texto no cambiaría con él.
  const cell = (i: number, bold = false, color: string = c.onSurface) => [
    { width: COL_W, textAlign: i === 0 ? ('left' as const) : ('right' as const), color, ...tabularNums },
    bold && figure,
  ];
  const vals = (t: Totals, bold: boolean) => (
    <>
      <Text variant="bodySmall" style={cell(1, bold)}>{m(t.income)}</Text>
      <Text variant="bodySmall" style={cell(2, bold)}>{m(t.spent)}</Text>
      <Text variant="bodySmall" style={cell(3, bold)}>{m(t.saved + t.invested)}</Text>
      <Text variant="bodySmall" style={cell(4, bold)}>{m(t.debtPaid)}</Text>
      <Text variant="bodySmall" style={cell(5, bold, t.remaining < 0 ? c.error : undefined)}>{m(t.remaining)}</Text>
    </>
  );
  const cards: { label: string; value: number }[] = [
    { label: 'Ingresos', value: total.income },
    { label: 'Gastado', value: total.spent },
    { label: 'Ahorrado', value: total.saved },
    { label: 'Invertido', value: total.invested },
    { label: 'Deuda pagada', value: total.debtPaid },
  ];

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        {years !== null && (
          <>
            <HeroCard>
              <Text variant="labelMedium" style={{ color: c.onHeroMuted }}>Patrimonio total</Text>
              <FitText size={32} style={[figure, { color: toneColor(patrimonio, c, true) }]}>
                {formatSignedMoney(patrimonio, cur)}
              </FitText>
              <View style={styles.breakdown}>
                <HeroStat label="Ahorros" value={m(savings)} />
                <HeroStat label="Inversiones" value={m(investments)} end />
              </View>
              <View style={styles.bankRow}>
                <View style={styles.bankText}>
                  <Text variant="labelMedium" style={{ color: c.onHeroMuted }}>Cuenta del banco</Text>
                  <FitText size={24} style={[figure, { color: bank < 0 ? c.heroError : c.onHero }]}>{m(bank)}</FitText>
                  <Text variant="bodySmall" style={{ color: c.onHeroMuted }}>
                    Se actualiza automáticamente con los movimientos
                  </Text>
                </View>
                <Button
                  compact
                  textColor={c.heroAccent}
                  accessibilityLabel="Editar saldo actual del banco"
                  onPress={() => setEditBank(true)}
                >
                  Editar
                </Button>
              </View>
            </HeroCard>

            {years.length === 0 && (
              <Text variant="bodyMedium" style={styles.empty}>Aún no hay movimientos.</Text>
            )}
            {years.length > 0 && (
              <>
                <View style={[styles.grid, styles.section]}>
                  {cards.map((k) => (
                    <Card key={k.label} mode="outlined" style={[styles.card, { backgroundColor: c.elevation.level1, borderColor: c.outlineVariant }]}>
                      <Card.Content>
                        <Text variant="labelMedium" style={{ color: c.onSurfaceVariant }}>{k.label}</Text>
                        <FitText size={22} style={figure}>{m(k.value)}</FitText>
                      </Card.Content>
                    </Card>
                  ))}
                  <HeroCard style={styles.card}>
                    <Text variant="labelMedium" style={{ color: c.onHeroMuted }}>Restante</Text>
                    <FitText size={22} style={[figure, { color: toneColor(total.remaining, c, true) }]}>
                      {formatSignedMoney(total.remaining, cur)}
                    </FitText>
                  </HeroCard>
                </View>

                <Text variant="titleMedium" style={styles.title}>Por año</Text>
                <ScrollView horizontal>
                  <View>
                    <View style={[styles.row, { borderColor: c.outlineVariant }]}>
                      {HEAD.map((t, i) => <Text key={t} variant="labelMedium" style={cell(i, true)}>{t}</Text>)}
                    </View>
                    {years.map((y) => (
                      <View key={y.year} style={[styles.row, { borderColor: c.outlineVariant }]}>
                        <Text variant="bodySmall" style={cell(0)}>{y.year}</Text>
                        {vals(y.t, false)}
                      </View>
                    ))}
                    <View style={[styles.row, { borderColor: c.outline }]}>
                      <Text variant="bodySmall" style={cell(0, true)}>Total</Text>
                      {vals(total, true)}
                    </View>
                  </View>
                </ScrollView>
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
  content: { padding: 16, paddingBottom: 32 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { flexBasis: '48%', flexGrow: 1 },
  title: { marginTop: 24, marginBottom: 8 },
  section: { marginTop: 16 },
  empty: { marginTop: 16 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  breakdown: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 16 },
  bankRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, marginTop: 12 },
  bankText: { flex: 1 },
});
