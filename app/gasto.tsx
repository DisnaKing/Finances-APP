import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, HelperText, Portal, Text, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ConfirmDialog } from '@/src/components/ConfirmDialog';
import { DateField, validDate } from '@/src/components/DateField';
import { useMonth } from '@/src/components/MonthContext';
import { useGuard } from '@/src/components/useGuard';
import * as q from '@/src/db/queries';
import { tapContent } from '@/src/components/cards';
import { useFigureStyle } from '@/src/components/ui';
import { categoryAppearance } from '@/src/lib/categoryStyle';
import { inkOn } from '@/src/lib/contrast';
import { centsToInput, formatMoney, insertAt, parseAmount } from '@/src/lib/money';
import { PRIMARY_CATEGORIES } from '@/src/lib/layout';
import { monthOf, today } from '@/src/lib/month';
import { useAppTheme } from '@/src/theme';
import { tabularNums } from '@/src/typography';

const OPS = [
  ['+', '+'],
  ['−', '-'],
  ['×', '*'],
  ['÷', '/'],
  ['(', '('],
  [')', ')'],
] as const;

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export default function Gasto() {
  const db = useSQLiteContext();
  const c = useAppTheme().colors;
  const figure = useFigureStyle();
  const { month } = useMonth();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editId = id ? Number(id) : null;

  const [cats, setCats] = useState<q.Category[]>([]);
  const [cur, setCur] = useState('€');
  const [amount, setAmount] = useState('');
  const [concept, setConcept] = useState('');
  const [catId, setCatId] = useState<number | null>(null);
  // Fecha por defecto: hoy si cae en el mes seleccionado, si no el día 1 de ese mes.
  const [date, setDate] = useState(() => (monthOf(today()) === month ? today() : `${month}-01`));
  const [askDelete, setAskDelete] = useState(false);
  const [moreCats, setMoreCats] = useState(false);
  const [busy, run] = useGuard();
  // Operadores: cursor/selección actuales del campo Importe y selección forzada tras insertar (se limpia al aplicarse).
  const amountRef = useRef<{ focus(): void }>(null);
  const selRef = useRef({ start: 0, end: 0 });
  const [forceSel, setForceSel] = useState<{ start: number; end: number } | undefined>();

  useEffect(() => {
    (async () => {
      try {
        const [cs, st] = await Promise.all([q.listCategories(db), q.getSettings(db)]);
        setCats(cs);
        setCur(st.currency);
        if (editId !== null) {
          const e = await q.getExpense(db, editId);
          if (e) {
            const t = centsToInput(e.amount);
            selRef.current = { start: t.length, end: t.length };
            setAmount(t);
            setConcept(e.concept);
            setCatId(e.category_id);
            setDate(e.date);
          }
        }
      } catch (e) {
        console.error(e);
      }
    })();
  }, [db, editId]);

  const parsed = amount.trim() === '' ? null : parseAmount(amount);
  const dateOk = validDate(date);
  const canSave = parsed !== null && parsed > 0 && dateOk && !busy;

  // keepLocked: la pantalla se cierra al terminar; si falla, se desbloquea.
  const save = () => {
    if (!canSave) return;
    return run(async () => {
      const name = concept.trim() || cats.find((k) => k.id === catId)?.name || 'Gasto';
      if (editId !== null) await q.updateExpense(db, editId, date, name, parsed, catId);
      else await q.addExpense(db, date, name, parsed, catId);
      router.back();
    }, true);
  };
  const addOp = (ch: string) => {
    const { start, end } = selRef.current;
    const r = insertAt(amount, ch, start, end);
    selRef.current = { start: r.pos, end: r.pos };
    setForceSel({ start: r.pos, end: r.pos });
    setAmount(r.text);
    amountRef.current?.focus();
  };

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <Stack.Screen options={{ headerRight: () => <Button onPress={save} disabled={!canSave} contentStyle={tapContent}>Guardar</Button> }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text variant="labelLarge" allowFontScaling style={styles.center}>Importe</Text>
        <TextInput
          mode="outlined"
          accessibilityLabel="Importe"
          ref={amountRef as never} // el tipo de ref de Paper exige RN+Paper a la vez; solo usamos focus()
          value={amount}
          onChangeText={(t) => {
            // Posición desconocida tras teclear (web no emite selectionchange al escribir): addOp añade al final
            // salvo que llegue un onSelectionChange posterior.
            selRef.current = { start: t.length, end: t.length };
            setForceSel(undefined);
            setAmount(t);
          }}
          selection={forceSel}
          onSelectionChange={(e) => {
            const { start, end } = e.nativeEvent.selection;
            selRef.current = { start, end };
            if (forceSel && forceSel.start === start && forceSel.end === end) setForceSel(undefined);
          }}
          autoFocus
          placeholder="0"
          keyboardType="decimal-pad"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="done"
          onSubmitEditing={save}
          error={amount.trim() !== '' && parsed === null}
          style={styles.amount}
          contentStyle={[styles.amountText, figure, tabularNums]}
          outlineStyle={styles.amountOutline}
        />
        <View style={styles.ops}>
          {OPS.map(([label, ch]) => (
            <Pressable
              key={ch}
              accessibilityRole="button"
              accessibilityLabel={`Operación ${label}`}
              onPress={() => addOp(ch)}
              style={[styles.op, { borderColor: c.outline, backgroundColor: c.elevation.level1 }]}
            >
              <Text allowFontScaling style={[styles.opLabel, { color: c.onSurface }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {amount.trim() !== '' &&
          (parsed === null ? (
            <HelperText type="error">Importe no válido</HelperText>
          ) : (
            <Text variant="titleMedium" style={[styles.result, tabularNums]}>= {formatMoney(parsed, cur)}</Text>
          ))}

        <Text variant="labelLarge" allowFontScaling style={styles.label}>Categoría</Text>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Categoría del gasto">
          {(() => {
            const selected = cats.find((k) => k.id === catId);
            const primary = cats.slice(0, PRIMARY_CATEGORIES);
            const shown = moreCats
              ? cats
              : selected && !primary.some((k) => k.id === selected.id)
                ? [...primary, selected]
                : primary;
            return (
              <>
                {shown.map((k) => {
                  const on = catId === k.id;
                  const look = categoryAppearance(k);
                  const ink = inkOn(look.color);
                  return (
                    <Pressable
                      key={k.id}
                      accessibilityRole="radio"
                      accessibilityLabel={k.name}
                      accessibilityState={{ selected: on, checked: on }}
                      onPress={() => setCatId(on ? null : k.id)}
                      style={[
                        styles.chip,
                        {
                          borderColor: look.color,
                          backgroundColor: on ? look.color : c.elevation.level1,
                        },
                      ]}
                    >
                      <MaterialCommunityIcons name={look.icon as IconName} size={20} color={on ? ink : look.color} />
                      <Text allowFontScaling variant="labelLarge" style={{ color: on ? ink : c.onSurface }}>{k.name}</Text>
                    </Pressable>
                  );
                })}
                {cats.length > PRIMARY_CATEGORIES ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={moreCats ? 'Ver menos categorías' : 'Más categorías'}
                    accessibilityState={{ expanded: moreCats }}
                    onPress={() => setMoreCats((v) => !v)}
                    style={[styles.chip, { borderColor: c.outline, backgroundColor: c.elevation.level1 }]}
                  >
                    <MaterialCommunityIcons name={moreCats ? 'chevron-up' : 'dots-horizontal'} size={20} color={c.onSurface} />
                    <Text allowFontScaling variant="labelLarge" style={{ color: c.onSurface }}>{moreCats ? 'Menos' : 'Más'}</Text>
                  </Pressable>
                ) : null}
              </>
            );
          })()}
        </View>

        <TextInput mode="outlined" label="Concepto (opcional)" value={concept} onChangeText={setConcept} style={styles.label} />

        <DateField value={date} onChange={setDate} compact />

        <Button mode="contained" onPress={save} disabled={!canSave} style={styles.label} contentStyle={tapContent}>Guardar</Button>
        {editId !== null && (
          <Button textColor={c.error} onPress={() => setAskDelete(true)} disabled={busy} style={styles.label} contentStyle={tapContent}>Borrar</Button>
        )}
      </ScrollView>

      <Portal>
        {askDelete && editId !== null && (
          <ConfirmDialog
            msg="¿Borrar este gasto?"
            ok={() => q.deleteExpense(db, editId)}
            onClose={(changed) => (changed ? router.back() : setAskDelete(false))}
          />
        )}
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  center: { textAlign: 'center' },
  amount: { marginTop: 4, backgroundColor: 'transparent' },
  amountText: { fontSize: 40, lineHeight: 48, textAlign: 'center', minHeight: 72 },
  amountOutline: { borderRadius: 16 },
  ops: { flexDirection: 'row', marginTop: 8, gap: 6 },
  op: { flex: 1, minWidth: 48, minHeight: 48, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  opLabel: { fontSize: 22, lineHeight: 28 },
  result: { marginTop: 6, textAlign: 'center' },
  label: { marginTop: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  chip: {
    minHeight: 48,
    minWidth: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 24,
    borderWidth: 2,
  },
});
