import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Switch, Text, TextInput } from 'react-native-paper';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { AmountField } from '@/src/components/AmountField';
import { DateField, validDate } from '@/src/components/DateField';
import { ConfirmDialog } from '@/src/components/ConfirmDialog';
import { ContribDialog } from '@/src/components/ContribDialog';
import { ContextualFab } from '@/src/components/ContextualFab';
import { PickTargetDialog } from '@/src/components/PickTargetDialog';
import { CategoryBadge, EmptyState, ExpandToggle, GroupedCard, ListRow, SectionHeader, tapContent } from '@/src/components/cards';
import { Bar, HeroCard, HeroStat } from '@/src/components/ui';
import { HISTORY_PREVIEW, SPACE, previewSlice } from '@/src/lib/layout';
import { useAppTheme } from '@/src/theme';
import { useGuard } from '@/src/components/useGuard';
import { useKeyboardHeight } from '@/src/components/useKeyboardHeight';
import * as q from '@/src/db/queries';
import { accruedInterest, goalStats, yearlyInterest } from '@/src/lib/calc';
import { centsToInput, formatMoney, formatPct, parseAmount } from '@/src/lib/money';
import { fabIntent, pickOrSingle } from '@/src/lib/nav';
import { tabularNums } from '@/src/typography';
import { formatDate, today } from '@/src/lib/month';

const parse = (t: string) => (t.trim() === '' ? 0 : parseAmount(t)); // vacío = 0

type Dlg =
  | { t: 'goal'; goal: q.Goal | null }
  | { t: 'detail'; goal: q.Goal }
  | { t: 'contrib'; targetId: number; title: string; defaultAmount: number; c: q.Contribution | null }
  | { t: 'pick' }
  | null;

function GoalDialog(p: {
  goal: q.Goal | null;
  onClose: (changed: boolean) => void;
}) {
  const { goal } = p;
  const db = useSQLiteContext();
  const [name, setName] = useState(goal?.name ?? '');
  const [target, setTarget] = useState(goal ? centsToInput(goal.target) : '');
  const [min, setMin] = useState(goal ? centsToInput(goal.min_monthly) : '');
  const [initial, setInitial] = useState(goal ? centsToInput(goal.initial) : '');
  const [startDate, setStartDate] = useState(goal ? (goal.start_date ?? '') : today()); // '' = sin fecha (metas antiguas)
  const [remun, setRemun] = useState((goal?.interest_rate ?? 0) > 0);
  const [rate, setRate] = useState(goal && goal.interest_rate > 0 ? String(goal.interest_rate).replace('.', ',') : '');
  const [busy, run] = useGuard();
  const [askDel, setAskDel] = useState(false);
  const kb = useKeyboardHeight();
  const rs = rate.trim().replace(',', '.');
  const rt = !remun ? 0 : /^\d+(\.\d+)?$/.test(rs) && Number(rs) > 0 && Number(rs) <= 100 ? Number(rs) : null;
  const errR = remun && rt === null ? 'Indica un porcentaje entre 0 y 100' : undefined;
  const t = parse(target);
  const m = parse(min);
  const i = parse(initial);
  const errT = target.trim() !== '' && t !== null && t <= 0 ? 'La meta debe ser mayor que 0' : undefined;
  const errM = m !== null && m < 0 ? 'No puede ser negativa' : undefined;
  const errI = i !== null && i < 0 ? 'No puede ser negativo' : undefined;
  const hasDate = startDate !== '';
  const td = today();
  const dateOk = !hasDate || (validDate(startDate) && startDate <= td);
  const ok = dateOk && name.trim() !== '' && t !== null && t > 0 && m !== null && m >= 0 && i !== null && i >= 0 && rt !== null && !busy;
  const save = () => {
    if (!ok) return;
    return run(async () => {
      if (goal) await q.updateGoal(db, goal.id, name.trim(), t, m, i, rt!, hasDate ? startDate : null);
      else await q.addGoal(db, name.trim(), t, m, i, rt!, hasDate ? startDate : null);
      p.onClose(true);
    }, true);
  };
  return (
    <>
    <Dialog visible onDismiss={() => p.onClose(false)} style={{ marginBottom: kb }}>
      <Dialog.Title>{goal ? 'Editar meta' : 'Nueva meta'}</Dialog.Title>
      <Dialog.ScrollArea>
        <ScrollView keyboardShouldPersistTaps="handled">
          <TextInput mode="outlined" dense label="Nombre" value={name} onChangeText={setName} />
          <AmountField label="Meta" value={target} onChange={setTarget} error={errT} />
          <AmountField label="Contribución mínima mensual" value={min} onChange={setMin} error={errM} />
          <AmountField label="Monto inicial" value={initial} onChange={setInitial} error={errI} />
          {hasDate ? (
            <DateField label="Fecha de creación" value={startDate} onChange={setStartDate} max={td} />
          ) : (
            <Button icon="calendar" onPress={() => setStartDate(td)}>Añadir fecha de creación</Button>
          )}
          <View style={styles.switchRow}>
            <Text variant="bodyLarge">Cuenta remunerada</Text>
            <Switch value={remun} onValueChange={setRemun} />
          </View>
          {remun && (
            <TextInput
              mode="outlined"
              dense
              label="Interés anual (TAE %)"
              value={rate}
              onChangeText={setRate}
              error={!!errR}
              keyboardType="decimal-pad"
              autoCorrect={false}
            />
          )}
          {errR && <HelperText type="error">{errR}</HelperText>}
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        {goal && (
          <Button disabled={busy} onPress={() => setAskDel(true)}>
            Borrar
          </Button>
        )}
        <Button onPress={() => p.onClose(false)}>Cancelar</Button>
        <Button onPress={save} disabled={!ok} contentStyle={tapContent}>Guardar</Button>
      </Dialog.Actions>
    </Dialog>
    {askDel && goal && (
      <ConfirmDialog msg={`¿Borrar la meta "${goal.name}" y todas sus aportaciones?`} ok={() => q.deleteGoal(db, goal.id)} onClose={(ch) => (ch ? p.onClose(true) : setAskDel(false))} />
    )}
    </>
  );
}

function GoalDetail(p: {
  goal: q.Goal;
  total: number;
  left: number;
  progress: number;
  monthsLeft: number | null;
  accrued: number;
  currency: string;
  onClose: () => void;
  onEdit: () => void;
  onContrib: () => void;
  onDelete: () => void;
}) {
  const c = useAppTheme().colors;
  const m = (x: number) => formatMoney(x, p.currency);
  return (
    <Dialog visible onDismiss={p.onClose}>
      <Dialog.Title>{p.goal.name}</Dialog.Title>
      <Dialog.ScrollArea>
        <ScrollView contentContainerStyle={styles.detailBody}>
          <Text variant="headlineSmall" allowFontScaling style={tabularNums}>{m(p.total)}</Text>
          <Text variant="bodyMedium" allowFontScaling style={{ color: c.onSurfaceVariant }}>de {m(p.goal.target)}</Text>
          <Bar progress={p.progress} height={8} color={c.primary} track={c.track} />
          <Text variant="bodyLarge" allowFontScaling style={tabularNums}>
            {p.left > 0 ? `Falta ${m(p.left)} (${formatPct(p.progress, false)})` : 'Meta alcanzada'}
            {p.monthsLeft !== null ? ` · ${p.monthsLeft} ${p.monthsLeft === 1 ? 'mes restante' : 'meses restantes'}` : ''}
          </Text>
          {p.goal.interest_rate > 0 && (
            <Text variant="bodyMedium" allowFontScaling style={tabularNums}>
              Remunerada {formatPct(p.goal.interest_rate / 100, false)} · intereses recibidos {m(p.accrued)} · ≈ {m(yearlyInterest(p.goal.interest_rate, p.total))}/año
            </Text>
          )}
          <Text variant="bodyMedium" allowFontScaling style={{ color: c.onSurfaceVariant }}>
            Mínimo mensual {m(p.goal.min_monthly)} · inicial {m(p.goal.initial)}
          </Text>
          <Button mode="contained" onPress={p.onContrib} contentStyle={tapContent} style={styles.detailBtn}>Aportar</Button>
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

export function AhorroScreen({ showFab }: { showFab: boolean }) {
  const db = useSQLiteContext();
  const c = useAppTheme().colors;
  const [cur, setCur] = useState('€');
  const [goals, setGoals] = useState<q.Goal[]>([]);
  const [regs, setRegs] = useState<q.Contribution[]>([]);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [askDel, setAskDel] = useState<q.Goal | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [accrued, setAccrued] = useState<Record<number, number>>({}); // id → interés ya abonado (céntimos)
  const seq = useRef(0);

  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const [g, r, st] = await Promise.all([q.listGoals(db), q.listContributions(db, 'savings'), q.getSettings(db)]);
      // Interés abonado: se recibe el último día de cada mes ya transcurrido y forma parte del saldo de la meta.
      const acc: Record<number, number> = {};
      const now = today();
      for (const x of g) {
        if (x.interest_rate <= 0) continue;
        acc[x.id] = accruedInterest(x.interest_rate, x.initial, await q.goalContribs(db, x.id), now, x.start_date);
      }
      if (n !== seq.current) return; // llegó otra carga más reciente
      setAccrued(acc);
      setGoals(g);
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
  const stats = goals.map((g) => ({ g, s: goalStats(g, g.contrib + (accrued[g.id] ?? 0)) }));
  const saved = stats.reduce((a, x) => a + x.s.total, 0);
  const left = stats.reduce((a, x) => a + x.s.left, 0);
  const intent = fabIntent(goals.length);
  const openContrib = (g: q.Goal) =>
    setDlg({ t: 'contrib', targetId: g.id, title: g.name, defaultAmount: g.min_monthly, c: null });
  const startAportar = () => {
    const pick = pickOrSingle(goals);
    if (pick.mode === 'single') openContrib(pick.item);
    else if (pick.mode === 'pick') setDlg({ t: 'pick' });
  };
  const fabActions =
    intent.kind === 'create'
      ? [{ id: 'goal', label: 'Nueva meta', icon: 'plus', accessibilityLabel: 'Nueva meta de ahorro', onPress: () => setDlg({ t: 'goal', goal: null }) }]
      : [
          ...(intent.canContribute
            ? [{ id: 'contrib', label: 'Aportar a una meta', icon: 'cash-plus', accessibilityLabel: 'Aportar a una meta de ahorro', onPress: startAportar }]
            : []),
          { id: 'goal', label: 'Nueva meta', icon: 'plus', accessibilityLabel: 'Nueva meta de ahorro', onPress: () => setDlg({ t: 'goal' as const, goal: null }) },
        ];

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <HeroCard style={styles.between}>
          <HeroStat label="Total ahorrado" value={m(saved)} />
          <HeroStat label="Falta total" value={m(left)} end />
        </HeroCard>

        <SectionHeader
          title="Metas"
          actionIcon={goals.length > 0 ? 'plus' : undefined}
          actionLabel={goals.length > 0 ? 'Añadir meta' : undefined}
          onAction={goals.length > 0 ? () => setDlg({ t: 'goal', goal: null }) : undefined}
        />
        {goals.length === 0 && (
          <EmptyState
            icon="piggy-bank"
            title="Aún no hay metas"
            message="Crea una meta para ver cuánto llevas y cuánto falta."
            actionLabel="Crear meta"
            onAction={() => setDlg({ t: 'goal', goal: null })}
          />
        )}
        {stats.length > 0 && (
          <GroupedCard>
            {stats.map(({ g, s }) => {
              const summary = [
                s.left > 0 ? `Falta ${m(s.left)} · ${formatPct(s.progress, false)}` : 'Meta alcanzada',
                s.monthsLeft !== null ? `${s.monthsLeft} ${s.monthsLeft === 1 ? 'mes' : 'meses'}` : '',
                g.interest_rate > 0 ? 'remunerada' : '',
              ].filter(Boolean).join(' · ');
              return (
                <ListRow
                  key={g.id}
                  title={g.name}
                  subtitle={summary}
                  amount={m(s.total)}
                  leading={<CategoryBadge icon="piggy-bank" color={c.primary} />}
                  accessibilityLabel={`${g.name}. Ahorrado ${m(s.total)}. ${s.left > 0 ? `Falta ${m(s.left)}` : 'Meta alcanzada'}`}
                  onPress={() => setDlg({ t: 'detail', goal: g })}
                />
              );
            })}
          </GroupedCard>
        )}

        <SectionHeader title="Registro" />
        {regs.length === 0 && (
          <Text variant="bodyMedium" allowFontScaling style={{ color: c.onSurfaceVariant }}>Sin aportaciones todavía.</Text>
        )}
        {regs.length > 0 && (
          <>
            <GroupedCard>
              {previewSlice(regs, showHistory, HISTORY_PREVIEW).map((r) => (
                <ListRow
                  key={r.id}
                  title={r.target_name ?? 'Meta borrada'}
                  subtitle={formatDate(r.date)}
                  amount={m(r.amount)}
                  accessibilityLabel={`Aportación a ${r.target_name ?? 'meta borrada'}, ${m(r.amount)}, ${formatDate(r.date)}`}
                  onPress={() => {
                    const goal = goals.find((x) => x.id === r.target_id);
                    setDlg({ t: 'contrib', targetId: r.target_id, title: goal?.name ?? 'Meta borrada', defaultAmount: goal?.min_monthly ?? 0, c: r });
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
        {dlg?.t === 'goal' && <GoalDialog goal={dlg.goal} onClose={close} />}
        {dlg?.t === 'detail' && (() => {
          const g = goals.find((x) => x.id === dlg.goal.id) ?? dlg.goal;
          const s = goalStats(g, g.contrib + (accrued[g.id] ?? 0));
          return (
            <GoalDetail
              goal={g}
              total={s.total}
              left={s.left}
              progress={s.progress}
              monthsLeft={s.monthsLeft}
              accrued={accrued[g.id] ?? 0}
              currency={cur}
              onClose={() => setDlg(null)}
              onEdit={() => setDlg({ t: 'goal', goal: g })}
              onContrib={() => setDlg({ t: 'contrib', targetId: g.id, title: g.name, defaultAmount: g.min_monthly, c: null })}
              onDelete={() => setAskDel(g)}
            />
          );
        })()}
        {dlg?.t === 'contrib' && (
          <ContribDialog
            kind="savings"
            targetId={dlg.targetId}
            title={dlg.title}
            c={dlg.c}
            defaultAmount={dlg.defaultAmount}
            onClose={close}
          />
        )}
        {askDel && (
          <ConfirmDialog
            msg={`¿Borrar la meta "${askDel.name}" y todas sus aportaciones?`}
            ok={() => q.deleteGoal(db, askDel.id)}
            onClose={(ch) => {
              setAskDel(null);
              if (ch) close(true);
            }}
          />
        )}
        {dlg?.t === 'pick' && (
          <PickTargetDialog
            title="¿A qué meta aportas?"
            items={goals.map((g) => ({ id: g.id, name: g.name }))}
            onPick={(id) => {
              const g = goals.find((x) => x.id === id);
              if (g) openContrib(g);
              else setDlg(null);
            }}
            onClose={() => setDlg(null)}
          />
        )}
      </Portal>
      {showFab && <ContextualFab accessibilityLabel="Añadir en ahorro" actions={fabActions} />}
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
  empty: { alignItems: 'center', paddingVertical: 8 },
  bar: { height: 8, borderRadius: 4, marginVertical: 4 },
  amt: { alignSelf: 'center' },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 8 },
  detailBtn: { marginTop: 12 },
  detailBody: { paddingVertical: 12, gap: 8 },
});
