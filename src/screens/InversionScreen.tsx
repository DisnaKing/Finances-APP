import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, TextInput } from 'react-native-paper';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { AmountField } from '@/src/components/AmountField';
import { ConfirmDialog } from '@/src/components/ConfirmDialog';
import { ContribDialog } from '@/src/components/ContribDialog';
import { ContextualFab } from '@/src/components/ContextualFab';
import { DateField, validDate } from '@/src/components/DateField';
import { PickTargetDialog } from '@/src/components/PickTargetDialog';
import { UnitsField } from '@/src/components/UnitsField';
import { CategoryBadge, EmptyState, ExpandToggle, GroupedCard, ListRow, SectionHeader, SignedFigure, tapContent } from '@/src/components/cards';
import { HeroCard, HeroStat } from '@/src/components/ui';
import { HISTORY_PREVIEW, SPACE, previewSlice } from '@/src/lib/layout';
import { useGuard } from '@/src/components/useGuard';
import { useKeyboardHeight } from '@/src/components/useKeyboardHeight';
import * as q from '@/src/db/queries';
import { onQuotesUpdated, refreshQuotes } from '@/src/db/quotesSync';
import { avgBuyPrice, contribUnits, investmentCostOnly, investmentCurrentValue, investmentStats, investmentTotalUnits, investmentTotals } from '@/src/lib/calc';
import { centsToInput, formatMoney, formatPct, formatSignedMoney, formatUnits, parseAmount, parseUnits, unitsToInput } from '@/src/lib/money';
import { formatDate, today } from '@/src/lib/month';
import { fabIntent, pickOrSingle } from '@/src/lib/nav';
import { toneColor, useAppTheme } from '@/src/theme';
import { tabularNums } from '@/src/typography';

const parse = (t: string) => (t.trim() === '' ? 0 : parseAmount(t)); // vacío = 0

type Dlg =
  | { t: 'inv'; inv: q.Investment | null }
  | { t: 'value'; inv: q.Investment; value: number }
  | { t: 'detail'; inv: q.Investment }
  | { t: 'contrib'; targetId: number; title: string; defaultAmount: number; c: q.Contribution | null }
  | { t: 'pick' }
  | null;

function InvDialog(p: {
  inv: q.Investment | null;
  onClose: (changed: boolean) => void;
}) {
  const { inv } = p;
  const db = useSQLiteContext();
  const [name, setName] = useState(inv?.name ?? '');
  const [initial, setInitial] = useState(inv ? centsToInput(inv.initial) : '');
  const [monthly, setMonthly] = useState(inv ? centsToInput(inv.monthly) : '');
  const [initialUnits, setInitialUnits] = useState(inv?.initial_units != null && inv.initial_units > 0 ? unitsToInput(inv.initial_units) : '');
  const [ticker, setTicker] = useState(inv?.ticker ?? '');
  const tk = ticker.trim().toUpperCase() || null;
  const [busy, run] = useGuard();
  const [askDel, setAskDel] = useState(false);
  const kb = useKeyboardHeight();
  const i = parse(initial);
  const m = parse(monthly);
  const iu = initialUnits.trim() === '' ? null : parseUnits(initialUnits);
  const errI = i !== null && i < 0 ? 'No puede ser negativa' : undefined;
  const errM = m !== null && m < 0 ? 'No puede ser negativa' : undefined;
  const errU = initialUnits.trim() !== '' && (iu === null || iu <= 0) ? 'Indica unidades mayores que 0' : undefined;
  const ok = name.trim() !== '' && i !== null && i >= 0 && m !== null && m >= 0 && !errU && !busy;
  const save = () => {
    if (!ok || i === null || m === null) return;
    return run(async () => {
      const units = iu !== null && iu > 0 ? iu : null;
      if (inv) await q.updateInvestment(db, inv.id, name.trim(), i, m, tk, units);
      else await q.addInvestment(db, name.trim(), i, m, tk, units);
      p.onClose(true);
    }, true);
  };
  return (
    <>
    <Dialog visible onDismiss={() => p.onClose(false)} style={{ marginBottom: kb }}>
      <Dialog.Title>{inv ? 'Editar inversión' : 'Nueva inversión'}</Dialog.Title>
      <Dialog.ScrollArea>
        <ScrollView keyboardShouldPersistTaps="handled">
          <TextInput mode="outlined" dense label="Nombre" value={name} onChangeText={setName} />
          <AmountField label="Aportación inicial" value={initial} onChange={setInitial} error={errI} />
          <UnitsField label="Unidades iniciales (opcional)" value={initialUnits} onChange={setInitialUnits} error={errU} />
          <AmountField label="Aportación mensual" value={monthly} onChange={setMonthly} error={errM} />
          <TextInput mode="outlined" dense label="Ticker (opcional, p. ej. NVDA)" value={ticker} onChangeText={setTicker} autoCapitalize="characters" autoCorrect={false} style={{ marginTop: 16 }} />
          <HelperText type="info">Con ticker, el valor usa el precio de mercado y las unidades (iniciales y de cada aportación). Si indicas las unidades iniciales, el monto inicial deja de contar a coste y pasa a valorarse al precio actual.</HelperText>
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        {inv && (
          <Button disabled={busy} onPress={() => setAskDel(true)}>
            Borrar
          </Button>
        )}
        <Button onPress={() => p.onClose(false)}>Cancelar</Button>
        <Button onPress={save} disabled={!ok} contentStyle={tapContent}>Guardar</Button>
      </Dialog.Actions>
    </Dialog>
    {askDel && inv && (
      <ConfirmDialog msg={`¿Borrar "${inv.name}" y todas sus aportaciones?`} ok={() => q.deleteInvestment(db, inv.id)} onClose={(ch) => (ch ? p.onClose(true) : setAskDel(false))} />
    )}
    </>
  );
}

function ValueDialog(p: { inv: q.Investment; value: number; onClose: (changed: boolean) => void }) {
  const db = useSQLiteContext();
  const [value, setValue] = useState(centsToInput(p.value));
  const [date, setDate] = useState(today());
  const [busy, run] = useGuard();
  const kb = useKeyboardHeight();
  const v = parse(value);
  const td = today();
  const errV = v !== null && v < 0 ? 'No puede ser negativo' : undefined;
  const ok = value.trim() !== '' && v !== null && v >= 0 && validDate(date) && date <= td && !busy;
  const save = () => {
    if (!ok) return;
    return run(async () => {
      await q.updateInvestmentValue(db, p.inv.id, v, date);
      p.onClose(true);
    }, true);
  };
  return (
    <Dialog visible onDismiss={() => p.onClose(false)} style={{ marginBottom: kb }}>
      <Dialog.Title>Actualizar valor de {p.inv.name}</Dialog.Title>
      <Dialog.ScrollArea>
        <ScrollView keyboardShouldPersistTaps="handled">
          <AmountField label="Valor actual" value={value} onChange={setValue} error={errV} />
          <DateField value={date} onChange={setDate} max={td} />
          <HelperText type="info">El valor incluye las aportaciones hasta esta fecha</HelperText>
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        <Button onPress={() => p.onClose(false)}>Cancelar</Button>
        <Button onPress={save} disabled={!ok} contentStyle={tapContent}>Guardar</Button>
      </Dialog.Actions>
    </Dialog>
  );
}

function AssetDetail(p: {
  inv: q.Investment;
  value: number;
  contributed: number;
  gain: number;
  gainPct: number;
  avg: number | null;
  currency: string;
  onClose: () => void;
  onEdit: () => void;
  onContrib: () => void;
  onValue: () => void;
  onDelete: () => void;
}) {
  const c = useAppTheme().colors;
  const m = (x: number) => formatMoney(x, p.currency);
  const valued = p.inv.ticker ? p.inv.quote_cents !== null : p.inv.value_date !== null;
  const units = investmentTotalUnits(p.inv);
  return (
    <Dialog visible onDismiss={p.onClose}>
      <Dialog.Title>{p.inv.name}</Dialog.Title>
      <Dialog.ScrollArea>
        <ScrollView contentContainerStyle={styles.detailBody}>
          <Text variant="headlineSmall" allowFontScaling style={tabularNums}>{m(p.value)}</Text>
          {p.inv.ticker ? <Text variant="bodyMedium" allowFontScaling>{p.inv.ticker}</Text> : null}
          {valued ? (
            <SignedFigure cents={p.gain} currency={p.currency} />
          ) : (
            <Text variant="bodyLarge" allowFontScaling>{p.inv.ticker ? 'Sin precio todavía' : 'Sin valorar'}</Text>
          )}
          {valued && (
            <Text variant="bodyMedium" allowFontScaling style={tabularNums}>
              {formatPct(p.gainPct)} respecto a lo aportado
            </Text>
          )}
          <Text variant="bodyLarge" allowFontScaling style={tabularNums}>Aportado {m(p.contributed)}</Text>
          {units > 0 && <Text variant="bodyLarge" allowFontScaling style={tabularNums}>{formatUnits(units)} unidades</Text>}
          {p.avg != null && <Text variant="bodyLarge" allowFontScaling style={tabularNums}>Precio medio de compra {m(p.avg)}</Text>}
          {p.inv.ticker && p.inv.quote_cents !== null && p.inv.quote_at && (
            <Text variant="bodyMedium" allowFontScaling style={tabularNums}>
              {p.inv.ticker} a {m(p.inv.quote_cents)} · {formatDate(p.inv.quote_at.slice(0, 10))}
            </Text>
          )}
          {p.inv.ticker && investmentCostOnly(p.inv) > 0 && (
            <Text variant="bodyMedium" allowFontScaling style={tabularNums}>
              {m(investmentCostOnly(p.inv))} sin unidades ni precio de compra: cuentan a coste
            </Text>
          )}
          {!p.inv.ticker && p.inv.value_date && (
            <Text variant="bodyMedium" allowFontScaling>Valor al {formatDate(p.inv.value_date)}</Text>
          )}
          <Text variant="bodyMedium" allowFontScaling style={{ color: c.onSurfaceVariant }}>
            Aportación mensual {m(p.inv.monthly)}
          </Text>
          <Button mode="contained" onPress={p.onContrib} contentStyle={tapContent} style={styles.detailBtn}>Aportar</Button>
          {!p.inv.ticker && <Button mode="outlined" onPress={p.onValue} contentStyle={tapContent}>Actualizar valor</Button>}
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

export function InversionScreen({ showFab }: { showFab: boolean }) {
  const db = useSQLiteContext();
  const c = useAppTheme().colors;
  const [cur, setCur] = useState('€');
  const [invs, setInvs] = useState<q.Investment[]>([]);
  const [regs, setRegs] = useState<q.Contribution[]>([]);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [askDel, setAskDel] = useState<q.Investment | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const [i, r, st] = await Promise.all([q.listInvestments(db), q.listContributions(db, 'investment'), q.getSettings(db)]);
      if (n !== seq.current) return; // llegó otra carga más reciente
      setInvs(i);
      setRegs(r);
      setCur(st.currency);
    } catch (err) {
      console.error(err);
    }
  }, [db]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => onQuotesUpdated(load), [load]);
  const [refreshing, setRefreshing] = useState(false);
  const [msg, setMsg] = useState('');
  const refresh = async () => {
    setRefreshing(true);
    const r = await refreshQuotes(db, true);
    setMsg(r.failed.length ? `No se pudo obtener: ${r.failed.join(', ')}` : r.updated ? 'Precios actualizados' : '');
    setRefreshing(false);
    load();
  };

  const m = (x: number) => formatMoney(x, cur);
  const close = (changed: boolean) => {
    setDlg(null);
    if (changed) load();
  };
  const rows = invs.map((inv) => {
    const value = investmentCurrentValue(inv);
    return { inv, value, s: investmentStats({ initial: inv.initial, current_value: value }, inv.contrib) };
  });
  const avg: Record<number, number | null> = Object.fromEntries(
    invs.map((inv) => [inv.id, avgBuyPrice(regs.filter((r) => r.target_id === inv.id), { amount: inv.initial, units: inv.initial_units })]),
  );
  const tot = investmentTotals(rows.map((x) => ({ contributed: x.s.contributed, value: x.value })));
  const gainColor = (g: number) => toneColor(g, c);
  const intent = fabIntent(invs.length);
  const openContrib = (inv: q.Investment) =>
    setDlg({ t: 'contrib', targetId: inv.id, title: inv.name, defaultAmount: inv.monthly, c: null });
  const startAportar = () => {
    const pick = pickOrSingle(invs);
    if (pick.mode === 'single') openContrib(pick.item);
    else if (pick.mode === 'pick') setDlg({ t: 'pick' });
  };
  const fabActions =
    intent.kind === 'create'
      ? [{ id: 'inv', label: 'Nueva inversión', icon: 'plus', accessibilityLabel: 'Nueva inversión', onPress: () => setDlg({ t: 'inv', inv: null }) }]
      : [
          ...(intent.canContribute
            ? [{ id: 'contrib', label: 'Aportar a un activo', icon: 'cash-plus', accessibilityLabel: 'Aportar a una inversión', onPress: startAportar }]
            : []),
          { id: 'inv', label: 'Nueva inversión', icon: 'plus', accessibilityLabel: 'Nueva inversión', onPress: () => setDlg({ t: 'inv' as const, inv: null }) },
        ];

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <HeroCard>
          <View style={styles.between}>
            <HeroStat label="Aportado" value={m(tot.contributed)} />
            <HeroStat label="Valor actual" value={m(tot.value)} end />
          </View>
          <Text variant="titleMedium" style={[styles.gap, tabularNums, { color: toneColor(tot.gain, c, true) }]}>
            Rendimiento {formatSignedMoney(tot.gain, cur)} ({formatPct(tot.gainPct)})
          </Text>
        </HeroCard>

        <SectionHeader
          title="Activos"
          actionIcon={invs.some((x) => x.ticker) ? 'refresh' : invs.length > 0 ? 'plus' : undefined}
          actionLabel={invs.some((x) => x.ticker) ? 'Actualizar precios' : invs.length > 0 ? 'Añadir inversión' : undefined}
          onAction={invs.some((x) => x.ticker) ? refresh : invs.length > 0 ? () => setDlg({ t: 'inv', inv: null }) : undefined}
          actionDisabled={refreshing}
          extraIcon={invs.some((x) => x.ticker) && invs.length > 0 ? 'plus' : undefined}
          extraLabel={invs.some((x) => x.ticker) && invs.length > 0 ? 'Añadir inversión' : undefined}
          onExtra={invs.some((x) => x.ticker) && invs.length > 0 ? () => setDlg({ t: 'inv', inv: null }) : undefined}
        />
        {msg !== '' && <HelperText type="info">{msg}</HelperText>}
        {invs.length === 0 && (
          <EmptyState
            icon="chart-line"
            title="Aún no hay inversiones"
            message="Añade un activo para seguir su valor y el rendimiento."
            actionLabel="Crear inversión"
            onAction={() => setDlg({ t: 'inv', inv: null })}
          />
        )}
        {rows.length > 0 && (
          <GroupedCard>
            {rows.map(({ inv, value, s }) => {
              const valued = inv.ticker ? inv.quote_cents !== null : inv.value_date !== null;
              const summary = !valued
                ? (inv.ticker ? `${inv.ticker} · sin precio todavía` : 'Sin valorar')
                : inv.ticker ?? undefined;
              return (
                <ListRow
                  key={inv.id}
                  title={inv.name}
                  subtitle={summary}
                  amount={m(value)}
                  amountColor={valued ? gainColor(s.gain) : undefined}
                  leading={<CategoryBadge icon={s.gain < 0 ? 'trending-down' : s.gain > 0 ? 'trending-up' : 'minus'} color={valued && s.gain !== 0 ? gainColor(s.gain) : c.primary} />}
                  footer={valued ? <SignedFigure cents={s.gain} currency={cur} /> : undefined}
                  accessibilityLabel={`${inv.name}. Valor ${m(value)}. ${summary ?? ''}${valued ? ` ${formatSignedMoney(s.gain, cur)} (${formatPct(s.gainPct)})` : ''}`}
                  onPress={() => setDlg({ t: 'detail', inv })}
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
              {previewSlice(regs, showHistory, HISTORY_PREVIEW).map((r) => {
                const u = contribUnits(r);
                const summary = formatDate(r.date) + (r.price != null ? ` · a ${m(r.price)}` : '') + (u !== null ? ` · ${formatUnits(u)} uds` : '');
                return (
                  <ListRow
                    key={r.id}
                    title={r.target_name ?? 'Inversión borrada'}
                    subtitle={summary}
                    amount={m(r.amount)}
                    accessibilityLabel={`Aportación a ${r.target_name ?? 'inversión borrada'}, ${m(r.amount)}, ${summary}`}
                    onPress={() => {
                      const inv = invs.find((x) => x.id === r.target_id);
                      setDlg({ t: 'contrib', targetId: r.target_id, title: inv?.name ?? 'Inversión borrada', defaultAmount: inv?.monthly ?? 0, c: r });
                    }}
                  />
                );
              })}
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
        {dlg?.t === 'inv' && <InvDialog inv={dlg.inv} onClose={close} />}
        {dlg?.t === 'detail' && (() => {
          const inv = invs.find((x) => x.id === dlg.inv.id) ?? dlg.inv;
          const value = investmentCurrentValue(inv);
          const s = investmentStats({ initial: inv.initial, current_value: value }, inv.contrib);
          return (
            <AssetDetail
              inv={inv}
              value={value}
              contributed={s.contributed}
              gain={s.gain}
              gainPct={s.gainPct}
              avg={avg[inv.id] ?? null}
              currency={cur}
              onClose={() => setDlg(null)}
              onEdit={() => setDlg({ t: 'inv', inv })}
              onContrib={() => setDlg({ t: 'contrib', targetId: inv.id, title: inv.name, defaultAmount: inv.monthly, c: null })}
              onValue={() => setDlg({ t: 'value', inv, value })}
              onDelete={() => setAskDel(inv)}
            />
          );
        })()}
        {askDel && (
          <ConfirmDialog
            msg={`¿Borrar "${askDel.name}" y todas sus aportaciones?`}
            ok={() => q.deleteInvestment(db, askDel.id)}
            onClose={(ch) => {
              setAskDel(null);
              if (ch) close(true);
            }}
          />
        )}
        {dlg?.t === 'value' && <ValueDialog inv={dlg.inv} value={dlg.value} onClose={close} />}
        {dlg?.t === 'contrib' && (
          <ContribDialog
            kind="investment"
            targetId={dlg.targetId}
            title={dlg.title}
            c={dlg.c}
            defaultAmount={dlg.defaultAmount}
            onClose={close}
          />
        )}
        {dlg?.t === 'pick' && (
          <PickTargetDialog
            title="¿A qué activo aportas?"
            items={invs.map((inv) => ({ id: inv.id, name: inv.name }))}
            onPick={(id) => {
              const inv = invs.find((x) => x.id === id);
              if (inv) openContrib(inv);
              else setDlg(null);
            }}
            onClose={() => setDlg(null)}
          />
        )}
      </Portal>
      {showFab && <ContextualFab accessibilityLabel="Añadir en inversión" actions={fabActions} />}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flex: 1 },
  content: { padding: SPACE.screen, paddingBottom: SPACE.fabClearance },
  title: { marginTop: SPACE.sectionTop },
  gap: { marginTop: 8 },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  empty: { alignItems: 'center', paddingVertical: 8 },
  actions: { flexDirection: 'row', marginLeft: -8 },
  amt: { alignSelf: 'center' },
  detailBtn: { marginTop: 12 },
  detailBody: { paddingVertical: 12, gap: 8 },
});
