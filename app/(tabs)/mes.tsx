import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Checkbox,
  Dialog,
  HelperText,
  Portal,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { AmountField } from '@/src/components/AmountField';
import { ConfirmDialog } from '@/src/components/ConfirmDialog';
import { useMonth } from '@/src/components/MonthContext';
import { MonthSelector } from '@/src/components/MonthSelector';
import { SegmentedTabs } from '@/src/components/SegmentedTabs';
import { CategoryBadge, EmptyState, GroupedCard, ListRow, SectionHeader, tapContent } from '@/src/components/cards';
import { AddExpenseFab } from '@/src/components/ui';
import { categoryAppearance } from '@/src/lib/categoryStyle';
import { SPACE } from '@/src/lib/layout';
import { useGuard } from '@/src/components/useGuard';
import { useKeyboardHeight } from '@/src/components/useKeyboardHeight';
import * as q from '@/src/db/queries';
import type { Bill, Expense, Income } from '@/src/db/queries';
import { centsToInput, formatMoney, parseAmount } from '@/src/lib/money';

type MesTab = 'gastos' | 'facturas' | 'ingresos';

const MES_TABS = [
  { value: 'gastos' as const, label: 'Gastos', icon: 'cart-outline' as const, a11y: 'Gastos del mes' },
  { value: 'facturas' as const, label: 'Facturas', icon: 'file-document-outline' as const, a11y: 'Facturas del mes' },
  { value: 'ingresos' as const, label: 'Ingresos', icon: 'cash-plus' as const, a11y: 'Ingresos del mes' },
];

const parse = (t: string) => (t.trim() === '' ? 0 : parseAmount(t)); // vacío = 0

type Dlg =
  | { t: 'income'; inc: Income | null }
  | { t: 'bill'; bill: Bill | null }
  | { t: 'confirm'; msg: string; ok: () => Promise<unknown> }
  | null;

function IncomeDialog({ inc, month, onClose }: { inc: Income | null; month: string; onClose: (changed: boolean) => void }) {
  const db = useSQLiteContext();
  const [concept, setConcept] = useState(inc?.concept ?? '');
  const [amount, setAmount] = useState(inc ? centsToInput(inc.amount) : '');
  const a = parse(amount);
  const [busy, run] = useGuard();
  const kb = useKeyboardHeight();
  const ok = concept.trim() !== '' && a !== null && !busy;
  // keepLocked: el diálogo se cierra (desmonta) al terminar bien.
  const save = () => {
    if (!ok) return;
    return run(async () => {
      if (inc) await q.updateIncome(db, inc.id, concept.trim(), a);
      else await q.addIncome(db, month, concept.trim(), a);
      onClose(true);
    }, true);
  };
  const del = () =>
    run(async () => {
      if (inc) await q.deleteIncome(db, inc.id);
      onClose(true);
    }, true);
  return (
    <Dialog visible onDismiss={() => onClose(false)} style={{ marginBottom: kb }}>
      <Dialog.Title>{inc ? 'Editar ingreso' : 'Añadir ingreso'}</Dialog.Title>
      <Dialog.Content>
        <TextInput mode="outlined" dense label="Concepto" value={concept} onChangeText={setConcept} />
        <AmountField label="Importe" value={amount} onChange={setAmount} />
      </Dialog.Content>
      <Dialog.Actions>
        {inc && <Button onPress={del} disabled={busy}>Borrar</Button>}
        <Button onPress={() => onClose(false)}>Cancelar</Button>
        <Button onPress={save} disabled={!ok} contentStyle={tapContent}>Guardar</Button>
      </Dialog.Actions>
    </Dialog>
  );
}

function BillDialog(p: {
  bill: Bill | null;
  month: string;
  onClose: (changed: boolean) => void;
  onConfirm: (msg: string, ok: () => Promise<unknown>) => void;
}) {
  const { bill, month } = p;
  const db = useSQLiteContext();
  const initAmount = bill && bill.payment_amount !== null ? centsToInput(bill.payment_amount) : '';
  const [amount, setAmount] = useState(initAmount);
  const [concept, setConcept] = useState(bill?.concept ?? '');
  const [budget, setBudget] = useState(bill ? centsToInput(bill.budget) : '');
  const b = parse(budget);
  const setAmt = amount.trim() !== '' && amount !== initAmount; // solo si el usuario lo ha tocado
  const am = setAmt ? parseAmount(amount) : 0;
  const [busy, run] = useGuard();
  const kb = useKeyboardHeight();
  const ok = concept.trim() !== '' && b !== null && am !== null && !busy;
  const save = () => {
    if (!ok) return;
    return run(async () => {
      if (bill) {
        await q.updateBill(db, bill.id, concept.trim(), b);
        if (setAmt) await q.setPaymentAmount(db, bill.id, month, am!);
      } else {
        await q.addBill(db, concept.trim(), b, month);
      }
      p.onClose(true);
    }, true);
  };
  const clearPayment = () =>
    run(async () => {
      if (bill) await q.deletePayment(db, bill.id, month);
      p.onClose(true);
    }, true);
  return (
    <Dialog visible onDismiss={() => p.onClose(false)} style={{ marginBottom: kb }}>
      <Dialog.Title>{bill ? 'Factura' : 'Añadir factura'}</Dialog.Title>
      <Dialog.ScrollArea>
        <ScrollView contentContainerStyle={styles.dlgBody}>
          {bill && <AmountField label="Importe de este mes" value={amount} onChange={setAmount} />}
          <TextInput mode="outlined" dense label="Concepto" value={concept} onChangeText={setConcept} />
          <AmountField label="Importe mensual" value={budget} onChange={setBudget} />
          {bill && (
            <>
              <HelperText type="info">Los cambios se aplican a todos los meses.</HelperText>
              {bill.payment_amount !== null && (
                <Button onPress={clearPayment} disabled={busy}>Quitar pago de este mes</Button>
              )}
              <Button
                onPress={() =>
                  p.onConfirm(
                    `¿Dejar de repetir "${bill.concept}" desde este mes? Se borran los pagos de este mes y posteriores.`,
                    () => q.endBill(db, bill.id, month),
                  )
                }
              >
                Dejar de repetir desde este mes
              </Button>
              <Button onPress={() => p.onConfirm(`¿Borrar la factura "${bill.concept}" y todos sus pagos?`, () => q.deleteBill(db, bill.id))}>
                Borrar factura
              </Button>
            </>
          )}
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        <Button onPress={() => p.onClose(false)}>Cancelar</Button>
        <Button onPress={save} disabled={!ok} contentStyle={tapContent}>Guardar</Button>
      </Dialog.Actions>
    </Dialog>
  );
}

export default function Mes() {
  const db = useSQLiteContext();
  const { month } = useMonth();
  const c = useTheme().colors;
  const [cur, setCur] = useState('€');
  const [incs, setIncs] = useState<Income[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [exps, setExps] = useState<Expense[]>([]);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [tab, setTab] = useState<MesTab>('gastos');
  const seq = useRef(0);

  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      await q.ensureIncomes(db, month);
      const [i, b, e, st] = await Promise.all([q.incomes(db, month), q.listBillsForMonth(db, month), q.listExpenses(db, month), q.getSettings(db)]);
      if (n !== seq.current) return; // llegó otra carga más reciente
      setIncs(i);
      setBills(b);
      setExps(e);
      setCur(st.currency);
    } catch (err) {
      console.error(err);
    }
  }, [db, month]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const m = (x: number) => formatMoney(x, cur);
  const close = (changed: boolean) => {
    setDlg(null);
    if (changed) load();
  };
  const confirm = (msg: string, ok: () => Promise<unknown>) => setDlg({ t: 'confirm', msg, ok });
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <SegmentedTabs
        value={tab}
        onChange={setTab}
        options={MES_TABS}
        accessibilityLabel="Mes: gastos, facturas o ingresos"
      />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <MonthSelector />

        {tab === 'ingresos' && (
          <>
            <SectionHeader
              title="Ingresos"
              amount={incs.length > 0 ? m(sum(incs.map((i) => i.amount))) : undefined}
              actionIcon="plus"
              actionLabel="Añadir ingreso"
              onAction={() => setDlg({ t: 'income', inc: null })}
            />
            {incs.length === 0 ? (
              <EmptyState
                icon="cash-plus"
                title="Sin ingresos"
                message="Añade el sueldo o cualquier otro ingreso de este mes."
                actionLabel="Añadir ingreso"
                onAction={() => setDlg({ t: 'income', inc: null })}
              />
            ) : (
              <GroupedCard>
                {incs.map((i) => (
                  <ListRow
                    key={i.id}
                    title={i.concept}
                    amount={m(i.amount)}
                    onPress={() => setDlg({ t: 'income', inc: i })}
                    accessibilityLabel={`Editar ingreso ${i.concept}, ${m(i.amount)}`}
                  />
                ))}
              </GroupedCard>
            )}
          </>
        )}

        {tab === 'facturas' && (
          <>
            <SectionHeader
              title="Facturas"
              amount={m(sum(bills.map((b) => b.payment_amount ?? 0)))}
              actionIcon="plus"
              actionLabel="Añadir factura"
              onAction={() => setDlg({ t: 'bill', bill: null })}
            />
            {bills.length === 0 ? (
              <EmptyState
                icon="file-document-outline"
                title="Sin facturas"
                message="Se repiten cada mes hasta que las des de baja."
                actionLabel="Añadir factura"
                onAction={() => setDlg({ t: 'bill', bill: null })}
              />
            ) : (
              <GroupedCard>
                {bills.map((b) => {
                  const paid = !!b.paid;
                  const toggle = async () => {
                    try {
                      await q.setBillPaid(db, b.id, month, !b.paid);
                    } catch (err) {
                      console.error(err);
                    }
                    load();
                  };
                  return (
                    <View key={b.id} style={styles.billRow}>
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: paid }}
                        accessibilityLabel={paid ? `${b.concept}, pagada` : `${b.concept}, pendiente de pago`}
                        onPress={toggle}
                        style={styles.check}
                      >
                        <View pointerEvents="none">
                          <Checkbox status={paid ? 'checked' : 'unchecked'} />
                        </View>
                      </Pressable>
                      <View style={styles.flex}>
                        <ListRow
                          title={b.concept}
                          subtitle={`${paid ? 'Pagada' : 'Pendiente'}${b.payment_amount === null ? ' · sin pago este mes' : ''}`}
                          amount={m(b.payment_amount ?? b.budget)}
                          amountColor={b.payment_amount === null ? c.onSurfaceVariant : undefined}
                          onPress={() => setDlg({ t: 'bill', bill: b })}
                          accessibilityLabel={`Editar factura ${b.concept}, ${paid ? 'pagada' : 'pendiente'}, ${m(b.payment_amount ?? b.budget)}`}
                        />
                      </View>
                    </View>
                  );
                })}
              </GroupedCard>
            )}
          </>
        )}

        {tab === 'gastos' && (
          <>
            <SectionHeader
              title="Gastos"
              amount={exps.length > 0 ? m(sum(exps.map((e) => e.amount))) : undefined}
              actionIcon="plus"
              actionLabel="Añadir gasto"
              onAction={() => router.navigate('/gasto')}
            />
            {exps.length === 0 ? (
              <EmptyState
                icon="cart-outline"
                title="Sin gastos"
                message="Los gastos del día a día de este mes aparecen aquí."
                actionLabel="Añadir gasto"
                onAction={() => router.navigate('/gasto')}
              />
            ) : (
              <GroupedCard>
                {exps.map((e) => {
                  const look = categoryAppearance({ name: e.category_name, color: e.category_color, icon: e.category_icon });
                  return (
                    <ListRow
                      key={e.id}
                      title={e.concept}
                      subtitle={`${e.category_name ?? 'Sin categoría'} · ${e.date.slice(8)}/${e.date.slice(5, 7)}`}
                      amount={m(e.amount)}
                      leading={<CategoryBadge icon={look.icon} color={look.color} />}
                      onPress={() => router.push({ pathname: '/gasto', params: { id: String(e.id) } })}
                      accessibilityLabel={`Editar gasto ${e.concept}, ${e.category_name ?? 'sin categoría'}, ${m(e.amount)}`}
                    />
                  );
                })}
              </GroupedCard>
            )}
          </>
        )}
      </ScrollView>

      <Portal>
        {dlg?.t === 'income' && <IncomeDialog inc={dlg.inc} month={month} onClose={close} />}
        {dlg?.t === 'bill' && <BillDialog bill={dlg.bill} month={month} onClose={close} onConfirm={confirm} />}
        {dlg?.t === 'confirm' && <ConfirmDialog msg={dlg.msg} ok={dlg.ok} onClose={close} />}
      </Portal>
      <AddExpenseFab />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flex: 1 },
  content: { padding: SPACE.screen, paddingBottom: SPACE.fabClearance },
  dlgBody: { paddingVertical: 8 },
  billRow: { flexDirection: 'row', alignItems: 'center' },
  check: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
