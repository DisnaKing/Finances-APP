import { useCallback, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, TextInput } from 'react-native-paper';
import { useFocusEffect } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useSQLiteContext } from 'expo-sqlite';
import { AmountField } from '@/src/components/AmountField';
import { CategoryBadge, SettingsCard, tapContent } from '@/src/components/cards';
import { CategoryPicker } from '@/src/components/CategoryPicker';
import { ConfirmDialog } from '@/src/components/ConfirmDialog';
import { PaletteSelector } from '@/src/components/PaletteSelector';
import { ThemeSelector } from '@/src/components/ThemeSelector';
import { categoryAppearance } from '@/src/lib/categoryStyle';
import { useThemePreference } from '@/src/components/ThemePreference';
import { saveFile } from '@/src/components/saveFile';
import { useGuard } from '@/src/components/useGuard';
import { useKeyboardHeight } from '@/src/components/useKeyboardHeight';
import * as q from '@/src/db/queries';
import { bankBalance, calibrateBankInitial } from '@/src/lib/calc';
import { NOT_BUDGET, parseWorkbook, validateBackup } from '@/src/lib/importXlsx';
import { backupName, toCsv } from '@/src/lib/export';
import { centsToInput, formatMoney, parseAmount } from '@/src/lib/money';
import { monthName, today } from '@/src/lib/month';
import { SPACE, useAppTheme } from '@/src/theme';
import { tabularNums } from '@/src/typography';

type Bill = Awaited<ReturnType<typeof q.listAllBills>>[number];
type Dlg = { t: 'cat'; cat: q.Category | null } | { t: 'bill'; bill: Bill } | null;

const DUP_MSG = 'Ya existe una categoría con ese nombre';

type Pending = { title: string; lines: string[]; warnings: string[]; diffs: string[]; apply: () => Promise<string> };
const XLSX_TYPES = ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel', 'application/octet-stream'];
const READ_ERR = 'No se pudo leer el archivo.';
const MAX_BYTES = 10 * 1024 * 1024;

/** Error con mensaje apto para mostrar tal cual; el resto se sustituye por un texto genérico. */
const userErr = (m: string) => Object.assign(new Error(m), { user: true });
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Elige un archivo y devuelve sus bytes (null si se cancela). */
async function pickBytes(type: string[]): Promise<ArrayBuffer | null> {
  const r = await DocumentPicker.getDocumentAsync({ type, copyToCacheDirectory: true });
  if (r.canceled) return null;
  const a = r.assets[0];
  if (a.size != null && a.size > MAX_BYTES) throw userErr('El archivo es demasiado grande (máximo 10 MB).');
  if (Platform.OS === 'web') return a.file ? a.file.arrayBuffer() : (await fetch(a.uri)).arrayBuffer();
  const f = new File(a.uri);
  try {
    return await f.arrayBuffer();
  } finally {
    try { f.delete(); } catch { /* copia en caché: si no se puede borrar, la limpia el sistema */ }
  }
}

function CategoryDialog(p: { cat: q.Category | null; names: string[]; count: number; onClose: (changed: boolean) => void }) {
  const { cat } = p;
  const db = useSQLiteContext();
  const seed = categoryAppearance(cat ?? { name: '', sort: p.count });
  const [name, setName] = useState(cat?.name ?? '');
  const [color, setColor] = useState(seed.color);
  const [icon, setIcon] = useState(seed.icon);
  const [dbErr, setDbErr] = useState('');
  const [busy, run] = useGuard();
  const [askDel, setAskDel] = useState(false);
  const kb = useKeyboardHeight();
  const n = name.trim();
  const dup = p.names.some((x) => x.toLowerCase() === n.toLowerCase() && x !== cat?.name);
  const err = dup ? DUP_MSG : dbErr || undefined;
  const ok = n !== '' && !err && !busy;
  const save = () => {
    if (!ok) return;
    return run(async () => {
      try {
        if (cat) await q.updateCategory(db, cat.id, n, color, icon);
        else await q.addCategory(db, n, color, icon);
      } catch (e) {
        setDbErr(/UNIQUE/i.test(String(e)) ? DUP_MSG : 'No se pudo guardar');
        throw e;
      }
      p.onClose(true);
    }, true);
  };
  return (
    <>
      <Dialog visible onDismiss={() => p.onClose(false)} style={{ marginBottom: kb }}>
        <Dialog.Title>{cat ? 'Editar categoría' : 'Nueva categoría'}</Dialog.Title>
        <Dialog.ScrollArea>
          <ScrollView keyboardShouldPersistTaps="handled">
            <TextInput mode="outlined" dense label="Nombre" value={name} error={!!err} onChangeText={(t) => { setName(t); setDbErr(''); }} />
            {err ? <HelperText type="error">{err}</HelperText> : null}
            <CategoryPicker color={color} icon={icon} onColor={setColor} onIcon={setIcon} />
            {cat && <HelperText type="info">Los cambios se aplican a todos los meses.</HelperText>}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          {cat && <Button disabled={busy} onPress={() => setAskDel(true)}>Borrar</Button>}
          <Button onPress={() => p.onClose(false)}>Cancelar</Button>
          <Button onPress={save} disabled={!ok} contentStyle={tapContent}>Guardar</Button>
        </Dialog.Actions>
      </Dialog>
      {askDel && cat && (
        <ConfirmDialog
          msg={`¿Borrar la categoría "${cat.name}"? Sus gastos quedarán sin categoría.`}
          ok={() => q.deleteCategory(db, cat.id)}
          onClose={(ch) => (ch ? p.onClose(true) : setAskDel(false))}
        />
      )}
    </>
  );
}

function BillDialog(p: { bill: Bill; onClose: (changed: boolean) => void }) {
  const { bill } = p;
  const db = useSQLiteContext();
  const [concept, setConcept] = useState(bill.concept);
  const [budget, setBudget] = useState(centsToInput(bill.budget));
  const [busy, run] = useGuard();
  const kb = useKeyboardHeight();
  const b = parseAmount(budget);
  const errB = budget.trim() !== '' && b !== null && b < 0 ? 'No puede ser negativo' : undefined;
  const ok = concept.trim() !== '' && b !== null && b >= 0 && !busy;
  const save = () => {
    if (!ok) return;
    return run(async () => {
      await q.updateBill(db, bill.id, concept.trim(), b);
      p.onClose(true);
    }, true);
  };
  return (
    <Dialog visible onDismiss={() => p.onClose(false)} style={{ marginBottom: kb }}>
      <Dialog.Title>Editar factura</Dialog.Title>
      <Dialog.ScrollArea>
        <ScrollView keyboardShouldPersistTaps="handled">
          <TextInput mode="outlined" dense label="Concepto" value={concept} onChangeText={setConcept} />
          <AmountField label="Importe mensual" value={budget} onChange={setBudget} error={errB} />
          <HelperText type="info">Los cambios se aplican a todos los meses.</HelperText>
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        <Button onPress={() => p.onClose(false)}>Cancelar</Button>
        <Button onPress={save} disabled={!ok} contentStyle={tapContent}>Guardar</Button>
      </Dialog.Actions>
    </Dialog>
  );
}

export default function Ajustes() {
  const db = useSQLiteContext();
  const c = useAppTheme().colors;
  const { reload: reloadTheme } = useThemePreference();
  const [cur, setCur] = useState('€');
  const [bank, setBank] = useState('');
  const [cats, setCats] = useState<q.Category[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [saved, setSaved] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadErr, setLoadErr] = useState(false);
  const [expErr, setExpErr] = useState('');
  const [impErr, setImpErr] = useState('');
  const [impOk, setImpOk] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);
  const [catsOpen, setCatsOpen] = useState(false);
  const [billsOpen, setBillsOpen] = useState(false);
  const [busy, run] = useGuard();
  const seq = useRef(0);

  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const [st, cs, bs, remaining] = await Promise.all([
        q.getSettings(db),
        q.listCategories(db),
        q.listAllBills(db),
        q.accumulatedRemaining(db),
      ]);
      if (n !== seq.current) return; // llegó otra carga más reciente
      setCur(st.currency);
      setBank(centsToInput(bankBalance(st.bankInitial, remaining)));
      setCats(cs);
      setBills(bs);
      setLoaded(true);
      setLoadErr(false);
    } catch (err) {
      console.error(err);
      setLoadErr(true);
    }
  }, [db]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const close = (changed: boolean) => {
    setDlg(null);
    if (changed) load();
  };

  const curOk = cur.trim().length >= 1 && cur.trim().length <= 4;
  const curErr = curOk ? undefined : 'De 1 a 4 caracteres';
  const bankN = bank.trim() === '' ? 0 : parseAmount(bank);
  const bankErr = bank.trim() !== '' && bankN === null ? 'Importe no válido' : undefined;
  const edit = (f: () => void) => { setSaved(false); f(); };
  const saveGeneral = () =>
    run(async () => {
      if (curErr || bankN === null) return;
      await q.setCurrency(db, cur.trim());
      const remaining = await q.accumulatedRemaining(db);
      await q.setBankInitial(db, calibrateBankInitial(bankN, remaining));
      setSaved(true);
      await load();
    });

  const exportAs = (what: 'json' | 'csv') =>
    run(async () => {
      setExpErr('');
      try {
        if (what === 'json') await saveFile(backupName(today()), JSON.stringify(await q.backupData(db), null, 2), 'application/json');
        else await saveFile(`mny-movimientos-${today()}.csv`, toCsv(await q.movements(db)), 'text/csv');
      } catch (e) {
        console.error(e);
        setExpErr('No se pudo exportar el archivo.');
      }
    });

  const fail = (e: unknown, fallback: string) => {
    console.error(e);
    setImpErr((e as { user?: boolean } | null)?.user ? (e as Error).message : fallback);
  };
  const start = (type: string[], prepare: (buf: ArrayBuffer) => Promise<Pending>) =>
    run(async () => {
      setImpErr('');
      setImpOk('');
      let buf: ArrayBuffer | null;
      try {
        buf = await pickBytes(type);
      } catch (e) {
        return fail(e, READ_ERR);
      }
      if (!buf) return;
      try {
        setPending(await prepare(buf));
      } catch (e) {
        fail(e, READ_ERR);
      }
    });

  const pickExcel = () =>
    start(XLSX_TYPES, async (buf) => {
      let plan;
      try {
        const m = await import('xlsx/dist/xlsx.mini.min.js');
        const XLSX = m.default ?? m;
        plan = parseWorkbook(XLSX.read(new Uint8Array(buf), { type: 'array', cellNF: true, cellFormula: false }));
      } catch (e) {
        console.error(e);
        throw userErr(NOT_BUDGET);
      }
      const n = (x: unknown[], one: string, many: string) => plural(x.length, one, many);
      return {
        title: 'Importar Excel',
        lines: [
          n(plan.months, 'mes', 'meses'), n(plan.bills, 'factura', 'facturas'), n(plan.expenses, 'gasto', 'gastos'),
          n(plan.goals, 'meta', 'metas'), n(plan.investments, 'inversión', 'inversiones'), n(plan.debts, 'deuda', 'deudas'),
          n(plan.contributions, 'aportación', 'aportaciones'),
        ],
        warnings: plan.warnings,
        diffs: plan.discrepancies.map((d) => `${d.month ? monthName(d.month) + ': ' : ''}${d.field} (diferencia ${formatMoney(d.diff, cur)})`),
        apply: async () => { await q.applyImport(db, plan); return 'Excel importado.'; },
      };
    });

  const pickBackup = () =>
    start(['application/json', 'text/plain', 'application/octet-stream'], async (buf) => {
      let json: unknown;
      try {
        json = JSON.parse(new TextDecoder().decode(buf));
      } catch {
        throw userErr('No parece una copia de mny');
      }
      // Valida ya con el esquema real; restoreBackup vuelve a validar antes de tocar nada.
      const v = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
      let b;
      try {
        b = validateBackup(json, q.BACKUP_TABLES, v?.user_version ?? 0);
      } catch (e) {
        throw userErr(e instanceof Error ? e.message : READ_ERR);
      }
      return {
        title: 'Restaurar copia',
        lines: q.BACKUP_TABLES.map((t) => `${t}: ${b.tables[t].length}`),
        warnings: [],
        diffs: [],
        apply: async () => { await q.restoreBackup(db, json); return 'Copia restaurada.'; },
      };
    });

  const confirmImport = () =>
    run(async () => {
      if (!pending) return;
      try {
        setImpOk(await pending.apply());
        setPending(null);
        await load();
        await reloadTheme();
      } catch (e) {
        setPending(null);
        fail(e, 'No se pudo importar; no se ha cambiado nada.');
      }
    });

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <SettingsCard icon="palette" title="Apariencia">
          <ThemeSelector />
          <PaletteSelector />
        </SettingsCard>

        <SettingsCard icon="cog" title="General">
          {loadErr ? <HelperText type="error">No se pudieron cargar los ajustes.</HelperText> : null}
          <TextInput mode="outlined" dense label="Moneda" value={cur} onChangeText={(t) => edit(() => setCur(t))} error={!!curErr} maxLength={4} autoCorrect={false} />
          {curErr ? <HelperText type="error">{curErr}</HelperText> : null}
          <AmountField label="Saldo actual del banco" value={bank} onChange={(t) => edit(() => setBank(t))} error={bankErr} signed />
          <Button mode="contained" onPress={saveGeneral} disabled={busy || !loaded || !!curErr || bankN === null} contentStyle={tapContent}>Guardar</Button>
          {saved ? <HelperText type="info">Guardado.</HelperText> : null}
        </SettingsCard>

        <SettingsCard
          icon="tag-outline"
          title="Categorías de gasto"
          collapsed={!catsOpen}
          onToggle={() => setCatsOpen((v) => !v)}
          summary={`${cats.length} ${cats.length === 1 ? 'categoría' : 'categorías'}`}
        >
          {cats.map((x) => {
            const look = categoryAppearance(x);
            return (
              <Pressable
                key={x.id}
                accessibilityRole="button"
                accessibilityLabel={`Editar categoría ${x.name}`}
                onPress={() => setDlg({ t: 'cat', cat: x })}
                style={styles.catRow}
              >
                <CategoryBadge icon={look.icon} color={look.color} />
                <Text variant="titleMedium" allowFontScaling style={styles.grow}>{x.name}</Text>
              </Pressable>
            );
          })}
          <Button icon="plus" onPress={() => setDlg({ t: 'cat', cat: null })} contentStyle={tapContent}>Añadir categoría</Button>
        </SettingsCard>

        <SettingsCard
          icon="file-document-outline"
          title="Facturas recurrentes"
          collapsed={!billsOpen}
          onToggle={() => setBillsOpen((v) => !v)}
          summary={bills.length === 0 ? 'Ninguna' : `${bills.length} ${bills.length === 1 ? 'factura' : 'facturas'}`}
        >
          {bills.length === 0 && <Text variant="bodyMedium" allowFontScaling>Aún no hay facturas. Se crean desde la pestaña Mes.</Text>}
          {bills.map((b) => (
            <Pressable
              key={b.id}
              accessibilityRole="button"
              accessibilityLabel={`Editar factura ${b.concept}`}
              onPress={() => setDlg({ t: 'bill', bill: b })}
              style={styles.catRow}
            >
              <View style={styles.grow}>
                <Text variant="titleMedium" allowFontScaling>{b.concept}</Text>
                <Text variant="bodyMedium" allowFontScaling style={tabularNums}>
                  {formatMoney(b.budget, cur)} · desde {monthName(b.start_month)}{b.end_month ? ` hasta ${monthName(b.end_month)}` : ''}
                </Text>
              </View>
              {b.end_month ? (
                <Button
                  compact
                  disabled={busy}
                  accessibilityLabel={`Reactivar ${b.concept}`}
                  onPress={() => run(async () => { await q.reactivateBill(db, b.id); await load(); })}
                  contentStyle={tapContent}
                >
                  Reactivar
                </Button>
              ) : null}
            </Pressable>
          ))}
        </SettingsCard>

        <SettingsCard icon="swap-vertical" title="Exportar e importar">
          <Button mode="outlined" icon="download" disabled={busy} onPress={() => exportAs('json')} contentStyle={tapContent}>Copia de seguridad (JSON)</Button>
          <Button mode="outlined" icon="table" disabled={busy} onPress={() => exportAs('csv')} contentStyle={tapContent}>Movimientos (CSV)</Button>
          {expErr !== '' ? <HelperText type="error">{expErr}</HelperText> : null}
          <Button mode="outlined" icon="file-excel" disabled={busy} accessibilityLabel="Importar Excel" onPress={pickExcel} contentStyle={tapContent}>Importar Excel (.xlsx)</Button>
          <Button mode="outlined" icon="backup-restore" disabled={busy} accessibilityLabel="Restaurar copia de seguridad" onPress={pickBackup} contentStyle={tapContent}>Restaurar copia (JSON)</Button>
          {impErr !== '' ? <HelperText type="error">{impErr}</HelperText> : null}
          {impOk !== '' ? <HelperText type="info">{impOk}</HelperText> : null}
        </SettingsCard>
      </ScrollView>

      <Portal>
        {pending && (
          <Dialog visible onDismiss={() => !busy && setPending(null)} style={{ maxHeight: '85%' }}>
            <Dialog.Title>{pending.title}</Dialog.Title>
            <Dialog.ScrollArea>
              <ScrollView>
                {pending.lines.map((l) => <Text key={l} variant="bodyMedium">{l}</Text>)}
                {pending.warnings.length > 0 && <Text variant="labelLarge" style={styles.sec}>Avisos</Text>}
                {pending.warnings.map((w, i) => <Text key={i} variant="bodySmall">{w}</Text>)}
                {pending.diffs.length > 0 && <Text variant="labelLarge" style={styles.sec}>Diferencias con el Excel</Text>}
                {pending.diffs.map((d, i) => <Text key={i} variant="bodySmall">{d}</Text>)}
                <Text variant="bodyMedium" style={styles.sec}>Se reemplazarán todos los datos actuales. Haz antes una copia de seguridad.</Text>
              </ScrollView>
            </Dialog.ScrollArea>
            <Dialog.Actions>
              <Button disabled={busy} onPress={() => exportAs('json')}>Copia</Button>
              <Button disabled={busy} onPress={() => setPending(null)}>Cancelar</Button>
              <Button disabled={busy} onPress={confirmImport}>Importar</Button>
            </Dialog.Actions>
          </Dialog>
        )}
        {dlg?.t === 'cat' && <CategoryDialog cat={dlg.cat} names={cats.map((x) => x.name)} count={cats.length} onClose={close} />}
        {dlg?.t === 'bill' && <BillDialog bill={dlg.bill} onClose={close} />}
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: SPACE.screen, paddingBottom: SPACE.scrollBottom, gap: SPACE.cardGap },
  sec: { marginTop: 12 },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 6 },
  grow: { flex: 1, minWidth: 0 },
});
