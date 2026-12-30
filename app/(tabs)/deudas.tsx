import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, TextInput } from 'react-native-paper';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { AmountField } from '@/src/components/AmountField';
import { ConfirmDialog } from '@/src/components/ConfirmDialog';
import { ContribDialog } from '@/src/components/ContribDialog';
import { ContextualFab } from '@/src/components/ContextualFab';
import { PickTargetDialog } from '@/src/components/PickTargetDialog';
import { CategoryBadge, EmptyState, ExpandToggle, GroupedCard, ListRow, SectionHeader, tapContent } from '@/src/components/cards';
import { Bar, HeroCard, HeroStat } from '@/src/components/ui';
import { HISTORY_PREVIEW, SPACE, previewSlice } from '@/src/lib/layout';
import { DateField, validDate } from '@/src/components/DateField';
import { fabIntent, pickOrSingle } from '@/src/lib/nav';
import { useGuard } from '@/src/components/useGuard';
import { useKeyboardHeight } from '@/src/components/useKeyboardHeight';
import * as q from '@/src/db/queries';
import { debtSchedule, debtStats, debtSummary, nper } from '@/src/lib/calc';
import { centsToInput, formatMoney, formatPct, parseAmount } from '@/src/lib/money';
import { currentMonth, formatDate, monthName, today } from '@/src/lib/month';
import { useAppTheme } from '@/src/theme';
import { font, tabularNums } from '@/src/typography';

/** "3,5" → 3.5 ; vacío = 0 ; no válido = null */
const parseRate = (t: string) => {
  const s = t.trim().replace(',', '.');
  return s === '' ? 0 : /^\d+(\.\d+)?$/.test(s) && Number(s) <= 100 ? Number(s) : null;
};
const short = (mo: string) => monthName(mo).replace(/^(\S{3})\S*/, '$1'); // "Ene 2026"

type Paid = Record<number, Record<string, number>>;
type Dlg =
  | { t: 'debt'; debt: q.Debt | null }
  | { t: 'detail'; debt: q.Debt }
  | { t: 'contrib'; targetId: number; title: string; defaultAmount: number; c: q.Contribution | null }
  | { t: 'amort'; debt: q.Debt }
  | { t: 'pick' }
  | null;

function DebtDialog(p: {
  debt: q.Debt | null;
  cur: string;
  onClose: (changed: boolean) => void;
}) {
  const { debt } = p;
  const db = useSQLiteContext();
  const [name, setName] = useState(debt?.name ?? '');
  const [principal, setPrincipal] = useState(debt ? centsToInput(debt.principal) : '');
  const [min, setMin] = useState(debt ? centsToInput(debt.min_payment) : '');
  const [rate, setRate] = useState(debt ? String(debt.annual_rate).replace('.', ',') : '');
  const [start, setStart] = useState(debt?.start_date ?? today());
  const [busy, run] = useGuard();
  const [askDel, setAskDel] = useState(false);
  const kb = useKeyboardHeight();
  const pr = parseAmount(principal);
  const mn = parseAmount(min);
  const rt = parseRate(rate);
  const errP = principal.trim() !== '' && pr !== null && pr <= 0 ? 'Debe ser mayor que 0' : undefined;
  const errM = min.trim() !== '' && mn !== null && mn <= 0 ? 'Debe ser mayor que 0' : undefined;
  const errR = rt === null ? 'Interés no válido (0 a 100)' : undefined;
  const interest = pr !== null && rt !== null ? Math.round((pr * rt) / 100 / 12) : 0;
  const lowMin = pr !== null && pr > 0 && mn !== null && mn > 0 && rt !== null && nper(rt / 1200, mn, pr) === null;
  const ok = name.trim() !== '' && pr !== null && pr > 0 && mn !== null && mn > 0 && rt !== null && validDate(start) && !busy;
  const save = () => {
    if (!ok) return;
    return run(async () => {
      if (debt) await q.updateDebt(db, debt.id, name.trim(), pr, mn, rt, start);
      else await q.addDebt(db, name.trim(), pr, mn, rt, start);
      p.onClose(true);
    }, true);
  };
  return (
    <>
    <Dialog visible onDismiss={() => p.onClose(false)} style={{ marginBottom: kb }}>
      <Dialog.Title>{debt ? 'Editar deuda' : 'Nueva deuda'}</Dialog.Title>
      <Dialog.ScrollArea>
        <ScrollView keyboardShouldPersistTaps="handled">
          <TextInput mode="outlined" dense label="Nombre" value={name} onChangeText={setName} />
          <AmountField label="Deuda inicial" value={principal} onChange={setPrincipal} error={errP} />
          <AmountField label="Pago mínimo mensual" value={min} onChange={setMin} error={errM} />
          {lowMin ? (
            <HelperText type="error">
              El pago mínimo no cubre los intereses mensuales ({formatMoney(interest, p.cur)}): la deuda no bajaría.
            </HelperText>
          ) : null}
          <TextInput mode="outlined" dense label="Interés anual (%)" value={rate} onChangeText={setRate} error={!!errR} keyboardType="decimal-pad" autoCorrect={false} />
          {errR ? <HelperText type="error">{errR}</HelperText> : null}
          <DateField label="Fecha de inicio" chips={false} value={start} onChange={setStart} />
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        {debt && (
          <Button disabled={busy} onPress={() => setAskDel(true)}>
            Borrar
          </Button>
        )}
        <Button onPress={() => p.onClose(false)}>Cancelar</Button>
        <Button onPress={save} disabled={!ok} contentStyle={tapContent}>Guardar</Button>
      </Dialog.Actions>
    </Dialog>
    {askDel && debt && (
      <ConfirmDialog msg={`¿Borrar la deuda "${debt.name}" y todos sus pagos?`} ok={() => q.deleteDebt(db, debt.id)} onClose={(ch) => (ch ? p.onClose(true) : setAskDel(false))} />
    )}
    </>
  );
}

function AmortDialog(p: { debt: q.Debt; paid: Record<string, number>; cur: string; onClose: () => void }) {
  const all = debtSchedule(p.debt, p.paid);
  const [n, setN] = useState(120);
  const rows = all.slice(0, n);
  const m = (x: number) => formatMoney(x, p.cur);
  const cell = (flex: number, right = true) => ({ flex, textAlign: right ? ('right' as const) : ('left' as const) });
  return (
    <Dialog visible onDismiss={p.onClose}>
      <Dialog.Title>Amortización · {p.debt.name}</Dialog.Title>
      <Dialog.ScrollArea>
        <ScrollView>
          <View style={styles.row}>
            {['Mes', 'Pago', 'Interés', 'Saldo'].map((h, i) => (
              <Text key={h} variant="labelMedium" style={cell(i === 0 ? 1.1 : 1, i > 0)}>{h}</Text>
            ))}
          </View>
          {rows.map((r) => {
            const paid = p.paid[r.month] !== undefined;
            const w = paid
              ? { fontFamily: font.bold, fontWeight: '400' as const, ...tabularNums }
              : tabularNums;
            return (
              <View key={r.month} style={styles.row}>
                <Text variant="bodySmall" style={[cell(1.1, false), w]}>{short(r.month)}</Text>
                <Text variant="bodySmall" style={[cell(1), w]}>{m(r.payment)}</Text>
                <Text variant="bodySmall" style={[cell(1), tabularNums]}>{m(r.interest)}</Text>
                <Text variant="bodySmall" style={[cell(1), tabularNums]}>{m(r.balance)}</Text>
              </View>
            );
          })}
          {all.length > n && <Button onPress={() => setN(n + 120)}>Ver más</Button>}
          {all.length === 600 && all[599].balance > 0 && n >= 600 && <Text variant="bodySmall">Se muestran los primeros 600 meses.</Text>}
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        <Text variant="bodySmall" style={styles.legend}>Negrita = pago real; el resto asume el pago mínimo.</Text>
        <Button onPress={p.onClose}>Cerrar</Button>
      </Dialog.Actions>
    </Dialog>
  );
}

function DebtDetail(p: {
  debt: q.Debt;
  balance: number;
  paidPct: number;
  monthsLeft: number | null;
  currency: string;
  onClose: () => void;
  onEdit: () => void;
  onPay: () => void;
  onAmort: () => void;
  onDelete: () => void;
}) {
  const c = useAppTheme().colors;
  const m = (x: number) => formatMoney(x, p.currency);
  const status = p.balance <= 0 ? 'Liquidada' : p.monthsLeft === null ? 'No baja con el pago mínimo' : `${p.monthsLeft} ${p.monthsLeft === 1 ? 'mes restante' : 'meses restantes'}`;
  return (
    <Dialog visible onDismiss={p.onClose}>
      <Dialog.Title>{p.debt.name}</Dialog.Title>
      <Dialog.ScrollArea>
        <ScrollView contentContainerStyle={styles.detailBody}>
          <Text variant="headlineSmall" allowFontScaling style={tabularNums}>{m(p.balance)}</Text>
          <Text variant="bodyLarge" allowFontScaling>{status}</Text>
          <Bar progress={p.paidPct} height={8} color={c.primary} track={c.track} />
          <Text variant="bodyLarge" allowFontScaling style={tabularNums}>
            {formatPct(p.paidPct, false)} pagado · mínimo {m(p.debt.min_payment)} · {formatPct(p.debt.annual_rate / 100, false)} anual
          </Text>
          <Text variant="bodyMedium" allowFontScaling style={{ color: c.onSurfaceVariant }}>
            Deuda inicial {m(p.debt.principal)} · desde {formatDate(p.debt.start_date)}
          </Text>
          {p.balance > 0 && <Button mode="contained" onPress={p.onPay} contentStyle={tapContent} style={styles.detailBtn}>Pagar</Button>}
          <Button mode="outlined" onPress={p.onAmort} contentStyle={tapContent}>Ver amortización</Button>
          <Button mode="outlined" onPress={p.onEdit} contentStyle={tapContent}>Editar</Button>
          <Button onPress={p.onDelete} textColor={c.negative} contentStyle={tapContent}>Borrar</Button>
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        <Button onPress={p.onClose} contentStyle={tapContent}>Cerrar</Button>
      </Dialog.Actions>
    </Dialog>
  );
}

export default function Deudas() {
  const db = useSQLiteContext();
  const c = useAppTheme().colors;
  const [cur, setCur] = useState('€');
  const [debts, setDebts] = useState<q.Debt[]>([]);
  const [paid, setPaid] = useState<Paid>({});
  const [regs, setRegs] = useState<q.Contribution[]>([]);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [askDel, setAskDel] = useState<q.Debt | null>(null);
  const [showSettled, setShowSettled] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const [d, p, r, st] = await Promise.all([q.listDebts(db), q.debtPaymentsByMonth(db), q.listContributions(db, 'debt'), q.getSettings(db)]);
      if (n !== seq.current) return; // llegó otra carga más reciente
      setDebts(d);
      setPaid(p);
      setRegs(r);
      setCur(st.currency);
    } catch (err) {
      console.error(err);
    }
  }, [db]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const m = (x: number) => formatMoney(x, cur);
  const close = (changed: boolean) => {
    setDlg(null);
    if (changed) load();
  };
  const now = currentMonth();
  const stats = new Map(debts.map((d) => [d.id, { d, s: debtStats(d, paid[d.id] ?? {}, now) }]));
  const sum = debtSummary([...stats.values()].map(({ d, s }) => ({ id: d.id, min_payment: d.min_payment, ...s })));
  const free =
    sum.totalBalance <= 0 ? 'Libre de deudas'
    : sum.freeMonth === null ? 'Nunca con el pago mínimo actual'
    : `Libre de deudas en ${monthName(sum.freeMonth)}`;

  const openDebts = debts.filter((d) => (stats.get(d.id)?.s.currentBalance ?? 0) > 0);
  const settledDebts = debts.filter((d) => (stats.get(d.id)?.s.currentBalance ?? 0) <= 0);
  const activeOrder = sum.order.filter((id) => (stats.get(id)?.s.currentBalance ?? 0) > 0);
  const settledOrder = sum.order.filter((id) => (stats.get(id)?.s.currentBalance ?? 0) <= 0);
  const intent = fabIntent(debts.length, openDebts.length);
  const openPay = (d: q.Debt) => {
    const bal = stats.get(d.id)?.s.currentBalance ?? 0;
    setDlg({ t: 'contrib', targetId: d.id, title: d.name, defaultAmount: Math.min(d.min_payment, bal), c: null });
  };
  const startPay = () => {
    const pick = pickOrSingle(openDebts);
    if (pick.mode === 'single') openPay(pick.item);
    else if (pick.mode === 'pick') setDlg({ t: 'pick' });
  };
  const fabActions =
    intent.kind === 'create'
      ? [{ id: 'debt', label: 'Nueva deuda', icon: 'plus', accessibilityLabel: 'Nueva deuda', onPress: () => setDlg({ t: 'debt', debt: null }) }]
      : [
          ...(intent.canContribute
            ? [{ id: 'pay', label: 'Registrar pago', icon: 'cash-plus', accessibilityLabel: 'Registrar un pago de deuda', onPress: startPay }]
            : []),
          { id: 'debt', label: 'Nueva deuda', icon: 'plus', accessibilityLabel: 'Nueva deuda', onPress: () => setDlg({ t: 'debt' as const, debt: null }) },
        ];

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {debts.length > 0 && (
          <HeroCard>
            <View style={styles.between}>
              <HeroStat label="Deuda total" value={m(sum.totalBalance)} />
              <HeroStat label="Pago mínimo total" value={m(sum.totalMin)} end />
            </View>
            <Text variant="bodyMedium" style={[styles.free, { color: c.onHero }]}>{free}</Text>
          </HeroCard>
        )}

        {debts.length === 0 && (
          <EmptyState
            icon="credit-card-outline"
            title="Sin deudas"
            message="Si anotas una deuda verás el saldo y cuándo quedas libre."
            actionLabel="Añadir deuda"
            onAction={() => setDlg({ t: 'debt', debt: null })}
          />
        )}
        {debts.length > 0 && (
          <SectionHeader
            title={activeOrder.length > 0 ? 'Activas' : 'Sin deudas activas'}
            actionIcon="plus"
            actionLabel="Añadir deuda"
            onAction={() => setDlg({ t: 'debt', debt: null })}
          />
        )}
        {activeOrder.length > 0 && (
          <GroupedCard>
            {activeOrder.map((id) => {
              const { d, s } = stats.get(id)!;
              const status = s.monthsLeft === null ? 'No baja con el mínimo' : `${s.monthsLeft} ${s.monthsLeft === 1 ? 'mes restante' : 'meses restantes'}`;
              return (
                <ListRow
                  key={id}
                  title={d.name}
                  subtitle={status}
                  amount={m(s.currentBalance)}
                  leading={<CategoryBadge icon="credit-card-outline" color={c.negative} />}
                  accessibilityLabel={`${d.name}. Saldo ${m(s.currentBalance)}. ${status}. ${formatPct(s.paidPct, false)} pagado`}
                  onPress={() => setDlg({ t: 'detail', debt: d })}
                />
              );
            })}
          </GroupedCard>
        )}
        {settledDebts.length > 0 && (
          <>
            <ExpandToggle
              expanded={showSettled}
              onPress={() => setShowSettled((v) => !v)}
              label={showSettled ? 'Ocultar liquidadas' : `Ver liquidadas (${settledOrder.length})`}
            />
            {showSettled ? (
              <GroupedCard>
                {settledOrder.map((id) => {
                  const { d, s } = stats.get(id)!;
                  return (
                    <ListRow
                      key={id}
                      title={d.name}
                      subtitle="Liquidada"
                      amount={m(s.currentBalance)}
                      leading={<CategoryBadge icon="credit-card-outline" color={c.primary} />}
                      accessibilityLabel={`${d.name}. Saldo ${m(s.currentBalance)}. Liquidada. ${formatPct(s.paidPct, false)} pagado`}
                      onPress={() => setDlg({ t: 'detail', debt: d })}
                    />
                  );
                })}
              </GroupedCard>
            ) : null}
          </>
        )}

        <SectionHeader title="Registro" />
        {regs.length === 0 && (
          <Text variant="bodyMedium" allowFontScaling style={{ color: c.onSurfaceVariant }}>Sin pagos todavía.</Text>
        )}
        {regs.length > 0 && (
          <>
            <GroupedCard>
              {previewSlice(regs, showHistory, HISTORY_PREVIEW).map((r) => (
                <ListRow
                  key={r.id}
                  title={r.target_name ?? 'Deuda borrada'}
                  subtitle={formatDate(r.date)}
                  amount={m(r.amount)}
                  accessibilityLabel={`Pago de ${r.target_name ?? 'deuda borrada'}, ${m(r.amount)}, ${formatDate(r.date)}`}
                  onPress={() => {
                    const debt = debts.find((x) => x.id === r.target_id);
                    setDlg({ t: 'contrib', targetId: r.target_id, title: debt?.name ?? 'Deuda borrada', defaultAmount: debt?.min_payment ?? 0, c: r });
                  }}
                />
              ))}
            </GroupedCard>
            {regs.length > HISTORY_PREVIEW ? (
              <ExpandToggle
                expanded={showHistory}
                onPress={() => setShowHistory((v) => !v)}
                label={showHistory ? 'Ocultar historial' : `Ver historial (${regs.length})`}
              />
            ) : null}
          </>
        )}
      </ScrollView>

      <Portal>
        {dlg?.t === 'debt' && <DebtDialog debt={dlg.debt} cur={cur} onClose={close} />}
        {dlg?.t === 'detail' && (() => {
          const d = debts.find((x) => x.id === dlg.debt.id) ?? dlg.debt;
          const s = stats.get(d.id)?.s ?? debtStats(d, paid[d.id] ?? {}, now);
          return (
            <DebtDetail
              debt={d}
              balance={s.currentBalance}
              paidPct={s.paidPct}
              monthsLeft={s.monthsLeft}
              currency={cur}
              onClose={() => setDlg(null)}
              onEdit={() => setDlg({ t: 'debt', debt: d })}
              onPay={() => setDlg({ t: 'contrib', targetId: d.id, title: d.name, defaultAmount: Math.min(d.min_payment, s.currentBalance), c: null })}
              onAmort={() => setDlg({ t: 'amort', debt: d })}
              onDelete={() => setAskDel(d)}
            />
          );
        })()}
        {askDel && (
          <ConfirmDialog
            msg={`¿Borrar la deuda "${askDel.name}" y todos sus pagos?`}
            ok={() => q.deleteDebt(db, askDel.id)}
            onClose={(ch) => {
              setAskDel(null);
              if (ch) close(true);
            }}
          />
        )}
        {dlg?.t === 'contrib' && (
          <ContribDialog kind="debt" targetId={dlg.targetId} title={dlg.title} c={dlg.c} defaultAmount={dlg.defaultAmount} minDate={debts.find((x) => x.id === dlg.targetId)?.start_date} onClose={close} />
        )}
        {dlg?.t === 'amort' && <AmortDialog debt={dlg.debt} paid={paid[dlg.debt.id] ?? {}} cur={cur} onClose={() => close(false)} />}
        {dlg?.t === 'pick' && (
          <PickTargetDialog
            title="¿Qué deuda pagas?"
            items={openDebts.map((d) => ({ id: d.id, name: d.name }))}
            onPick={(id) => {
              const d = debts.find((x) => x.id === id);
              if (d) openPay(d);
              else setDlg(null);
            }}
            onClose={() => setDlg(null)}
          />
        )}
      </Portal>
      <ContextualFab accessibilityLabel="Añadir en deudas" actions={fabActions} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flex: 1 },
  content: { padding: SPACE.screen, paddingBottom: SPACE.fabClearance },
  title: { marginTop: SPACE.sectionTop },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  end: { alignItems: 'flex-end' },
  free: { marginTop: 8 },
  empty: { alignItems: 'center', paddingVertical: 8 },
  bar: { height: 8, borderRadius: 4, marginVertical: 4 },
  link: { alignSelf: 'flex-start' },
  amt: { alignSelf: 'center' },
  row: { flexDirection: 'row', paddingVertical: 4, gap: 4 },
  legend: { flex: 1 },
  detailBtn: { marginTop: 12 },
  detailBody: { paddingVertical: 12, gap: 8 },
});
