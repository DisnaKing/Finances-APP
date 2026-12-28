import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Button, Dialog, HelperText } from 'react-native-paper';
import { useSQLiteContext } from 'expo-sqlite';
import { AmountField } from '@/src/components/AmountField';
import { ConfirmDialog } from '@/src/components/ConfirmDialog';
import { DateField, validDate } from '@/src/components/DateField';
import { UnitsField } from '@/src/components/UnitsField';
import { useGuard } from '@/src/components/useGuard';
import { useKeyboardHeight } from '@/src/components/useKeyboardHeight';
import * as q from '@/src/db/queries';
import { contribUnits, priceFromUnits, unitsFor } from '@/src/lib/calc';
import { centsToInput, formatMoney, formatUnits, parseAmount, parseUnits, unitsToInput } from '@/src/lib/money';
import { today } from '@/src/lib/month';

/** Aportar/pagar (c = null) o editar/borrar un registro de una meta, inversión o deuda. */
export function ContribDialog(p: {
  kind: q.ContribKind;
  targetId: number;
  title: string;
  c: q.Contribution | null;
  defaultAmount?: number;
  /** ISO: fecha mínima (deudas: inicio de la deuda). */
  minDate?: string;
  onClose: (changed: boolean) => void;
}) {
  const { c } = p;
  const db = useSQLiteContext();
  const [amount, setAmount] = useState(c ? centsToInput(c.amount) : p.defaultAmount ? centsToInput(p.defaultAmount) : '');
  const [date, setDate] = useState(c?.date ?? today());
  const [price, setPrice] = useState(c?.price != null ? centsToInput(c.price) : '');
  const [units, setUnits] = useState(() => {
    if (c?.units != null && c.units > 0) return unitsToInput(c.units);
    const derived = c ? contribUnits(c) : null;
    return derived !== null && c?.price != null ? unitsToInput(derived) : '';
  });
  // Qué campo manda: unidades exactas (bróker) o precio de compra (se derivan las unidades).
  const [src, setSrc] = useState<'units' | 'price' | null>(
    c?.units != null && c.units > 0 ? 'units' : c?.price != null ? 'price' : null,
  );
  const [busy, run] = useGuard();
  const [askDel, setAskDel] = useState(false);
  const kb = useKeyboardHeight();
  const a = parseAmount(amount);
  const debt = p.kind === 'debt';
  const inv = p.kind === 'investment';
  const pr = price.trim() === '' ? null : parseAmount(price); // vacío = sin precio
  const un = units.trim() === '' ? null : parseUnits(units);
  const errP = price.trim() !== '' && (pr === null || pr <= 0) ? 'Indica un precio mayor que 0' : undefined;
  const errU = units.trim() !== '' && (un === null || un <= 0) ? 'Indica unidades mayores que 0' : undefined;
  const derivedUnits = a !== null && pr !== null && pr > 0 ? unitsFor(a, pr) : null;
  const impliedPrice = a !== null && un !== null && un > 0 ? priceFromUnits(a, un) : null;
  const ok =
    a !== null &&
    a > 0 &&
    validDate(date) &&
    (p.minDate === undefined || date >= p.minDate) &&
    !errP &&
    !errU &&
    !busy;
  const onAmount = (t: string) => {
    setAmount(t);
    const na = parseAmount(t);
    if (!inv || na === null || na <= 0) return;
    if (src === 'units' && un !== null && un > 0) {
      const ip = priceFromUnits(na, un);
      if (ip !== null) setPrice(centsToInput(ip));
    } else if (src === 'price' && pr !== null && pr > 0) {
      const du = unitsFor(na, pr);
      if (du !== null) setUnits(unitsToInput(du));
    }
  };
  const onUnits = (t: string) => {
    setUnits(t);
    setSrc(t.trim() === '' ? (price.trim() === '' ? null : 'price') : 'units');
    const nu = t.trim() === '' ? null : parseUnits(t);
    if (a !== null && a > 0 && nu !== null && nu > 0) {
      const ip = priceFromUnits(a, nu);
      if (ip !== null) setPrice(centsToInput(ip));
    }
  };
  const onPrice = (t: string) => {
    setPrice(t);
    setSrc(t.trim() === '' ? (units.trim() === '' ? null : 'units') : 'price');
    const np = t.trim() === '' ? null : parseAmount(t);
    if (a !== null && a > 0 && np !== null && np > 0) {
      const du = unitsFor(a, np);
      if (du !== null) setUnits(unitsToInput(du));
    }
  };
  const save = () => {
    if (!ok || a === null) return;
    return run(async () => {
      let pc: number | null = null;
      let uc: number | null = null;
      if (inv) {
        if (src === 'units' && un !== null && un > 0) {
          uc = un;
          pc = pr !== null && pr > 0 ? pr : impliedPrice;
        } else if (pr !== null && pr > 0) {
          pc = pr;
          uc = null; // se derivan de importe / precio, como hasta ahora
        }
      }
      if (c) await q.updateContribution(db, c.id, date, a, pc, uc);
      else await q.addContribution(db, p.kind, p.targetId, date, a, pc, uc);
      p.onClose(true);
    }, true);
  };
  return (
    <>
    <Dialog visible onDismiss={() => p.onClose(false)} style={{ marginBottom: kb }}>
      <Dialog.Title>{debt ? (c ? 'Editar pago' : `Pagar ${p.title}`) : c ? 'Editar aportación' : `Aportar a ${p.title}`}</Dialog.Title>
      <Dialog.ScrollArea>
        <ScrollView keyboardShouldPersistTaps="handled">
          <AmountField label="Importe" value={amount} onChange={onAmount} />
          <DateField value={date} onChange={setDate} min={p.minDate} />
          {inv && <UnitsField label="Unidades (opcional)" value={units} onChange={onUnits} error={errU} />}
          {inv && <AmountField label="Precio de compra por unidad (opcional)" value={price} onChange={onPrice} error={errP} />}
          {inv && src === 'units' && impliedPrice !== null && (
            <HelperText type="info" style={{ fontVariant: ['tabular-nums'] }}>≈ {formatMoney(impliedPrice)} por unidad</HelperText>
          )}
          {inv && src !== 'units' && derivedUnits !== null && (
            <HelperText type="info" style={{ fontVariant: ['tabular-nums'] }}>≈ {formatUnits(derivedUnits)} unidades</HelperText>
          )}
          {inv && (
            <HelperText type="info">
              Si el bróker indica las participaciones exactas, escríbelas en Unidades. Si no, basta el precio de compra.
            </HelperText>
          )}
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        {c && <Button onPress={() => setAskDel(true)} disabled={busy}>Borrar</Button>}
        <Button onPress={() => p.onClose(false)}>Cancelar</Button>
        <Button onPress={save} disabled={!ok}>Guardar</Button>
      </Dialog.Actions>
    </Dialog>
    {askDel && c && (
      <ConfirmDialog msg={debt ? '¿Borrar este pago?' : '¿Borrar esta aportación?'} ok={() => q.deleteContribution(db, c.id)} onClose={(ch) => (ch ? p.onClose(true) : setAskDel(false))} />
    )}
    </>
  );
}
