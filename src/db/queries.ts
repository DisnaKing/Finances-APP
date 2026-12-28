import type { SQLiteDatabase } from 'expo-sqlite';
import {
  accruedInterest,
  bankBalance,
  billVisible,
  investmentsTotal,
  monthSummary,
  parseBankInitial,
  patrimonioAsOf,
  patrimonioTotal,
  reactivationPlan,
  savingsTotal,
  yearSummary,
  type GoalHistory,
  type InvestmentHistory,
  type MonthFlow,
  type MonthInput,
} from '@/src/lib/calc';
import { categoryAppearance, withCategoryDefaults } from '@/src/lib/categoryStyle';
import { norm, validateBackup, type ImportPlan } from '@/src/lib/importXlsx';
import { addMonths, currentMonth, monthOf, monthRange, today } from '@/src/lib/month';
import { parsePalette, type PaletteId } from '@/src/lib/palette';
import { parseThemePreference, type ThemePreference } from '@/src/lib/themePref';

// Solo runAsync/getAllAsync/withTransactionAsync: withExclusiveTransactionAsync usa otra conexión
// con foreign_keys OFF y no dispararía las cascadas.

// BEGIN/COMMIT sobre una única conexión: dos transacciones solapadas se pisan, y una escritura suelta
// durante una transacción se colaría dentro de ella. TODA escritura pasa por esta cola.
// Nunca llamar a write()/tx() dentro del callback de una tx (interbloqueo): usar db.runAsync directo.
let queue: Promise<unknown> = Promise.resolve();
const write = <T>(fn: () => Promise<T>): Promise<T> => {
  const p = queue.then(fn);
  queue = p.catch(() => {});
  return p;
};
const tx = (db: SQLiteDatabase, fn: () => Promise<void>) => write(() => db.withTransactionAsync(fn));

/** Fecha de un pago nuevo: hoy si cae en `month`, si no el día 1. */
const paymentDate = (month: string) => (monthOf(today()) === month ? today() : `${month}-01`);

export type Category = { id: number; name: string; color: string | null; icon: string | null; sort: number };
export type Income = { id: number; month: string; concept: string; budget: number; amount: number };
export type Bill = {
  id: number;
  concept: string;
  budget: number;
  start_month: string;
  end_month: string | null;
  payment_amount: number | null; // null = sin pago este mes
  paid: number; // 0 | 1
};
export type Expense = {
  id: number;
  date: string;
  concept: string;
  amount: number;
  category_id: number | null;
  category_name: string | null;
  category_color: string | null;
  category_icon: string | null;
};

// --- Ajustes y categorías ---

export async function getSettings(db: SQLiteDatabase): Promise<{ currency: string; bankInitial: number; theme: ThemePreference; palette: PaletteId }> {
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    currency: s.currency ?? '€',
    bankInitial: parseBankInitial(s.bank_initial),
    theme: parseThemePreference(s.theme),
    palette: parsePalette(s.palette),
  };
}

export const listCategories = (db: SQLiteDatabase) =>
  db.getAllAsync<Category>('SELECT id, name, color, icon, sort FROM category ORDER BY sort, id');

// --- Ingresos ---

export const incomes = (db: SQLiteDatabase, month: string) =>
  db.getAllAsync<Income>('SELECT * FROM income WHERE month = ? ORDER BY id', month);

/**
 * Meses futuros: nada. Si el mes (<= actual) no tiene ingresos, copia el concepto (importe 0) del último
 * mes anterior con ingresos; si no hay ninguno, crea Sueldo/Ingresos extra/Otros a 0. Ambas sentencias son
 * idempotentes (NOT EXISTS) y van en una transacción serializada.
 */
export async function ensureIncomes(db: SQLiteDatabase, month: string): Promise<void> {
  if (month > currentMonth()) return;
  await tx(db, async () => {
    await db.runAsync(
      `INSERT INTO income (month, concept, budget, amount)
       SELECT ?, concept, 0, 0 FROM income
       WHERE month = (SELECT MAX(month) FROM income WHERE month < ?)
         AND NOT EXISTS (SELECT 1 FROM income WHERE month = ?)
       ORDER BY id`,
      month,
      month,
      month,
    );
    await db.runAsync(
      `INSERT INTO income (month, concept, budget, amount)
       SELECT ?, c, 0, 0 FROM (SELECT 'Sueldo' AS c UNION ALL SELECT 'Ingresos extra' UNION ALL SELECT 'Otros')
       WHERE NOT EXISTS (SELECT 1 FROM income WHERE month = ?)`,
      month,
      month,
    );
  });
}

export const addIncome = (db: SQLiteDatabase, month: string, concept: string, amount: number) =>
  write(() => db.runAsync('INSERT INTO income (month, concept, budget, amount) VALUES (?, ?, 0, ?)', month, concept, amount));

export const updateIncome = (db: SQLiteDatabase, id: number, concept: string, amount: number) =>
  write(() => db.runAsync('UPDATE income SET concept = ?, amount = ? WHERE id = ?', concept, amount, id));

export const deleteIncome = (db: SQLiteDatabase, id: number) => write(() => db.runAsync('DELETE FROM income WHERE id = ?', id));

// --- Facturas ---

export async function listBillsForMonth(db: SQLiteDatabase, month: string): Promise<Bill[]> {
  const rows = await db.getAllAsync<Bill>(
    `SELECT b.id, b.concept, b.budget, b.start_month, b.end_month,
            p.amount AS payment_amount, COALESCE(p.paid, 0) AS paid
     FROM bill b LEFT JOIN bill_payment p ON p.bill_id = b.id AND p.month = ?
     ORDER BY b.id`,
    month,
  );
  return rows.filter((b) => billVisible(b, month, b.payment_amount !== null));
}

export const addBill = (db: SQLiteDatabase, concept: string, budget: number, start_month: string) =>
  write(() => db.runAsync('INSERT INTO bill (concept, budget, start_month) VALUES (?, ?, ?)', concept, budget, start_month));

export const updateBill = (db: SQLiteDatabase, id: number, concept: string, budget: number) =>
  write(() => db.runAsync('UPDATE bill SET concept = ?, budget = ? WHERE id = ?', concept, budget, id));

/**
 * "Dejar de repetir desde este mes": borra los pagos de `month` en adelante y fija end_month = mes anterior
 * (nunca lo alarga); si queda antes del inicio y sin pagos, se borra la factura.
 */
export const endBill = (db: SQLiteDatabase, id: number, month: string) =>
  tx(db, async () => {
    const end = addMonths(month, -1);
    await db.runAsync('DELETE FROM bill_payment WHERE bill_id = ? AND month >= ?', id, month);
    await db.runAsync('UPDATE bill SET end_month = MIN(COALESCE(end_month, ?), ?) WHERE id = ?', end, end, id);
    await db.runAsync(
      'DELETE FROM bill WHERE id = ? AND end_month < start_month AND NOT EXISTS (SELECT 1 FROM bill_payment WHERE bill_id = ?)',
      id,
      id,
    );
  });

export const deleteBill = (db: SQLiteDatabase, id: number) => write(() => db.runAsync('DELETE FROM bill WHERE id = ?', id)); // cascada a bill_payment

/** Marca/desmarca pagada. Sin pago previo, lo crea con importe = presupuesto de la factura. */
export const setBillPaid = (db: SQLiteDatabase, billId: number, month: string, paid: boolean) =>
  write(() => db.runAsync(
    `INSERT INTO bill_payment (bill_id, month, amount, date, paid)
     SELECT id, ?, budget, ?, ? FROM bill WHERE id = ?
     ON CONFLICT (bill_id, month) DO UPDATE SET paid = excluded.paid`,
    month,
    paymentDate(month),
    paid ? 1 : 0,
    billId,
  ));

/** Upsert del importe real del mes; conserva `paid`. */
export const setPaymentAmount = (db: SQLiteDatabase, billId: number, month: string, amount: number) =>
  write(() => db.runAsync(
    `INSERT INTO bill_payment (bill_id, month, amount, date, paid) VALUES (?, ?, ?, ?, 0)
     ON CONFLICT (bill_id, month) DO UPDATE SET amount = excluded.amount`,
    billId,
    month,
    amount,
    paymentDate(month),
  ));

/** Quita el pago de la factura en ese mes (deshace un check/importe accidental). */
export const deletePayment = (db: SQLiteDatabase, billId: number, month: string) =>
  write(() => db.runAsync('DELETE FROM bill_payment WHERE bill_id = ? AND month = ?', billId, month));

// --- Gastos ---

const EXPENSE_SELECT = `SELECT e.id, e.date, e.concept, e.amount, e.category_id,
  c.name AS category_name, c.color AS category_color, c.icon AS category_icon
  FROM expense e LEFT JOIN category c ON c.id = e.category_id`;

export function listExpenses(db: SQLiteDatabase, month: string) {
  const [first, last] = monthRange(month);
  return db.getAllAsync<Expense>(`${EXPENSE_SELECT} WHERE e.date BETWEEN ? AND ? ORDER BY e.date DESC, e.id DESC`, first, last);
}

export const getExpense = (db: SQLiteDatabase, id: number) =>
  db.getFirstAsync<Expense>(`${EXPENSE_SELECT} WHERE e.id = ?`, id);

export const addExpense = (db: SQLiteDatabase, date: string, concept: string, amount: number, categoryId: number | null) =>
  write(() => db.runAsync('INSERT INTO expense (date, concept, amount, category_id) VALUES (?, ?, ?, ?)', date, concept, amount, categoryId));

export const updateExpense = (
  db: SQLiteDatabase,
  id: number,
  date: string,
  concept: string,
  amount: number,
  categoryId: number | null,
) =>
  write(() => db.runAsync('UPDATE expense SET date = ?, concept = ?, amount = ?, category_id = ? WHERE id = ?', date, concept, amount, categoryId, id));

export const deleteExpense = (db: SQLiteDatabase, id: number) => write(() => db.runAsync('DELETE FROM expense WHERE id = ?', id));

// --- Resumen ---

export function contributionsForMonth(db: SQLiteDatabase, month: string) {
  const [first, last] = monthRange(month);
  return db.getAllAsync<{ kind: 'savings' | 'investment' | 'debt'; amount: number }>(
    'SELECT kind, amount FROM contribution WHERE date BETWEEN ? AND ?',
    first,
    last,
  );
}

/** Todo lo que necesita `monthSummary` para el mes. */
export async function monthInput(db: SQLiteDatabase, month: string): Promise<MonthInput> {
  const [inc, bills, exps, contribs] = await Promise.all([
    incomes(db, month),
    listBillsForMonth(db, month),
    listExpenses(db, month),
    contributionsForMonth(db, month),
  ]);
  return {
    incomes: inc,
    bills: bills.map((b) => ({ amount: b.payment_amount })),
    expenses: exps.map((e) => ({ amount: e.amount })),
    contributions: contribs,
  };
}

// --- Ahorro e inversión ---

export type ContribKind = 'savings' | 'investment' | 'debt';
export type Goal = {
  id: number;
  name: string;
  target: number;
  min_monthly: number;
  initial: number;
  interest_rate: number; // TAE anual en %; 0 = no es cuenta remunerada
  start_date: string | null; // fecha de creación (ISO); el monto inicial rinde desde ahí
  contrib: number;
};
export type Investment = {
  id: number;
  name: string;
  initial: number;
  monthly: number;
  current_value: number;
  value_date: string | null;
  contrib: number;
  contrib_after: number; // Σ aportaciones con date > value_date (0 si sin valorar)
  ticker: string | null; // símbolo de mercado (p. ej. NVDA); null = valoración manual
  quote_cents: number | null; // último precio por unidad, en la moneda de la app
  quote_at: string | null; // ISO de la última consulta
  initial_units: number | null; // participaciones del monto inicial; NULL = el inicial cuenta a coste
  units: number; // Σ unidades de las aportaciones (exactas, o importe / precio)
  unpriced: number; // Σ importe de las aportaciones sin unidades ni precio de compra
};
export type Contribution = {
  id: number;
  date: string;
  kind: ContribKind;
  target_id: number;
  amount: number;
  price: number | null; // precio de compra por unidad (céntimos); NULL = sin registrar
  units: number | null; // participaciones exactas; NULL = derivar de amount/price
  target_name: string | null;
};

const contribSum = (kind: ContribKind, table: string) =>
  `(SELECT COALESCE(SUM(amount), 0) FROM contribution WHERE kind = '${kind}' AND target_id = ${table}.id) AS contrib`;

export const listGoals = (db: SQLiteDatabase) =>
  db.getAllAsync<Goal>(`SELECT *, ${contribSum('savings', 'savings_goal')} FROM savings_goal ORDER BY id`);

export const addGoal = (db: SQLiteDatabase, name: string, target: number, min_monthly: number, initial: number, interest_rate: number, start_date: string | null) =>
  write(() =>
    db.runAsync('INSERT INTO savings_goal (name, target, min_monthly, initial, interest_rate, start_date) VALUES (?, ?, ?, ?, ?, ?)', name, target, min_monthly, initial, interest_rate, start_date),
  );

export const updateGoal = (db: SQLiteDatabase, id: number, name: string, target: number, min_monthly: number, initial: number, interest_rate: number, start_date: string | null) =>
  write(() =>
    db.runAsync('UPDATE savings_goal SET name = ?, target = ?, min_monthly = ?, initial = ?, interest_rate = ?, start_date = ? WHERE id = ?', name, target, min_monthly, initial, interest_rate, start_date, id),
  );

/** Aportaciones de una meta agrupadas por mes ('YYYY-MM' → céntimos), para calcular intereses. */
export const goalContribs = (db: SQLiteDatabase, id: number) =>
  db.getAllAsync<{ date: string; amount: number }>(
    "SELECT date, amount FROM contribution WHERE kind = 'savings' AND target_id = ?",
    id,
  );

// contribution.target_id no es FK (polimórfico): la cascada es manual y en la misma transacción.
export const deleteGoal = (db: SQLiteDatabase, id: number) =>
  tx(db, async () => {
    await db.runAsync("DELETE FROM contribution WHERE kind = 'savings' AND target_id = ?", id);
    await db.runAsync('DELETE FROM savings_goal WHERE id = ?', id);
  });

export const listInvestments = (db: SQLiteDatabase) =>
  db.getAllAsync<Investment>(`SELECT *, ${contribSum('investment', 'investment')},
    (SELECT COALESCE(SUM(c.amount), 0) FROM contribution c WHERE c.kind = 'investment' AND c.target_id = investment.id
       AND investment.value_date IS NOT NULL AND c.date > investment.value_date) AS contrib_after
    ,(SELECT COALESCE(SUM(CASE
         WHEN c.units IS NOT NULL AND c.units > 0 THEN c.units
         WHEN c.price IS NOT NULL AND c.price > 0 THEN c.amount * 1.0 / c.price
         ELSE 0 END), 0) FROM contribution c
       WHERE c.kind = 'investment' AND c.target_id = investment.id) AS units,
    (SELECT COALESCE(SUM(CASE
         WHEN (c.units IS NULL OR c.units <= 0) AND (c.price IS NULL OR c.price <= 0) THEN c.amount
         ELSE 0 END), 0) FROM contribution c
       WHERE c.kind = 'investment' AND c.target_id = investment.id) AS unpriced
    FROM investment ORDER BY id`);

export const addInvestment = (db: SQLiteDatabase, name: string, initial: number, monthly: number, ticker: string | null, initial_units: number | null = null) =>
  write(() => db.runAsync('INSERT INTO investment (name, initial, monthly, ticker, initial_units) VALUES (?, ?, ?, ?, ?)', name, initial, monthly, ticker, initial_units));

// Si cambia el ticker se descarta el precio anterior (era de otro activo).
export const updateInvestment = (db: SQLiteDatabase, id: number, name: string, initial: number, monthly: number, ticker: string | null, initial_units: number | null = null) =>
  write(() =>
    db.runAsync(
      'UPDATE investment SET name = ?, initial = ?, monthly = ?, initial_units = ?, quote_cents = CASE WHEN ticker IS ? THEN quote_cents END, quote_at = CASE WHEN ticker IS ? THEN quote_at END, ticker = ? WHERE id = ?',
      name, initial, monthly, initial_units, ticker, ticker, ticker, id,
    ),
  );

export const setQuote = (db: SQLiteDatabase, id: number, cents: number, at: string) =>
  write(() => db.runAsync('UPDATE investment SET quote_cents = ?, quote_at = ? WHERE id = ?', cents, at, id));

export const deleteInvestment = (db: SQLiteDatabase, id: number) =>
  tx(db, async () => {
    await db.runAsync("DELETE FROM contribution WHERE kind = 'investment' AND target_id = ?", id);
    await db.runAsync('DELETE FROM investment WHERE id = ?', id);
  });

export const updateInvestmentValue = (db: SQLiteDatabase, id: number, cents: number, date: string) =>
  write(() => db.runAsync('UPDATE investment SET current_value = ?, value_date = ? WHERE id = ?', cents, date, id));

/** Aportaciones de un tipo (opcionalmente de un destino), más recientes primero. `target_name` = meta/inversión/deuda. */
export const listContributions = (db: SQLiteDatabase, kind: ContribKind, targetId?: number) =>
  db.getAllAsync<Contribution>(
    `SELECT c.*, COALESCE(g.name, i.name, d.name) AS target_name FROM contribution c
     LEFT JOIN savings_goal g ON c.kind = 'savings' AND g.id = c.target_id
     LEFT JOIN investment i ON c.kind = 'investment' AND i.id = c.target_id
     LEFT JOIN debt d ON c.kind = 'debt' AND d.id = c.target_id
     WHERE c.kind = ?${targetId === undefined ? '' : ' AND c.target_id = ?'}
     ORDER BY c.date DESC, c.id DESC`,
    ...(targetId === undefined ? [kind] : [kind, targetId]),
  );

export const addContribution = (db: SQLiteDatabase, kind: ContribKind, targetId: number, date: string, amount: number, price: number | null = null, units: number | null = null) =>
  write(() => db.runAsync('INSERT INTO contribution (date, kind, target_id, amount, price, units) VALUES (?, ?, ?, ?, ?, ?)', date, kind, targetId, amount, price, units));

export const updateContribution = (db: SQLiteDatabase, id: number, date: string, amount: number, price: number | null = null, units: number | null = null) =>
  write(() => db.runAsync('UPDATE contribution SET date = ?, amount = ?, price = ?, units = ? WHERE id = ?', date, amount, price, units, id));

export const deleteContribution = (db: SQLiteDatabase, id: number) => write(() => db.runAsync('DELETE FROM contribution WHERE id = ?', id));

// --- Deudas ---

export type Debt = { id: number; name: string; principal: number; min_payment: number; annual_rate: number; start_date: string };

export const listDebts = (db: SQLiteDatabase) => db.getAllAsync<Debt>('SELECT * FROM debt ORDER BY id');

export const addDebt = (db: SQLiteDatabase, name: string, principal: number, min_payment: number, annual_rate: number, start_date: string) =>
  write(() => db.runAsync('INSERT INTO debt (name, principal, min_payment, annual_rate, start_date) VALUES (?, ?, ?, ?, ?)', name, principal, min_payment, annual_rate, start_date));

export const updateDebt = (db: SQLiteDatabase, id: number, name: string, principal: number, min_payment: number, annual_rate: number, start_date: string) =>
  write(() => db.runAsync('UPDATE debt SET name = ?, principal = ?, min_payment = ?, annual_rate = ?, start_date = ? WHERE id = ?', name, principal, min_payment, annual_rate, start_date, id));

export const deleteDebt = (db: SQLiteDatabase, id: number) =>
  tx(db, async () => {
    await db.runAsync("DELETE FROM contribution WHERE kind = 'debt' AND target_id = ?", id);
    await db.runAsync('DELETE FROM debt WHERE id = ?', id);
  });

/** Pagos reales por deuda y mes: { [debtId]: { 'YYYY-MM': Σcéntimos } }. */
export async function debtPaymentsByMonth(db: SQLiteDatabase): Promise<Record<number, Record<string, number>>> {
  const rows = await db.getAllAsync<{ id: number; m: string; s: number }>(
    "SELECT target_id AS id, substr(date, 1, 7) AS m, SUM(amount) AS s FROM contribution WHERE kind = 'debt' GROUP BY target_id, m",
  );
  const out: Record<number, Record<string, number>> = {};
  for (const r of rows) (out[r.id] ??= {})[r.m] = r.s;
  return out;
}

// --- Anual ---

/** MonthInput de los 12 meses del año (solo lecturas, no crea ingresos). */
export const yearInputs = (db: SQLiteDatabase, year: number) =>
  Promise.all(Array.from({ length: 12 }, (_, i) => monthInput(db, `${year}-${String(i + 1).padStart(2, '0')}`)));

/** Primer y último año con algún dato (ingresos, gastos, pagos de facturas o aportaciones); null si no hay nada. */
export async function dataYears(db: SQLiteDatabase): Promise<[number, number] | null> {
  const r = await db.getFirstAsync<{ a: string | null; b: string | null }>(
    `SELECT MIN(y) AS a, MAX(y) AS b FROM (
       SELECT substr(month, 1, 4) AS y FROM income UNION ALL SELECT substr(date, 1, 4) FROM expense
       UNION ALL SELECT substr(month, 1, 4) FROM bill_payment UNION ALL SELECT substr(date, 1, 4) FROM contribution)`,
  );
  return r?.a && r.b ? [Number(r.a), Number(r.b)] : null;
}

const groupContribs = (rows: { target_id: number; date: string; amount: number }[]) => {
  const map = new Map<number, { date: string; amount: number }[]>();
  for (const r of rows) {
    const list = map.get(r.target_id) ?? [];
    list.push({ date: r.date, amount: r.amount });
    map.set(r.target_id, list);
  }
  return map;
};

/**
 * Piezas para reconstruir el patrimonio a coste en cualquier mes pasado:
 * flujos mensuales (restante), metas con sus aportaciones e inversiones a coste.
 */
export async function patrimonioContext(db: SQLiteDatabase): Promise<{
  currency: string;
  bankInitial: number;
  flows: MonthFlow[];
  goals: GoalHistory[];
  investments: InvestmentHistory[];
}> {
  const [st, goals, goalRows, invs, invRows, range] = await Promise.all([
    getSettings(db),
    listGoals(db),
    db.getAllAsync<{ target_id: number; date: string; amount: number }>(
      "SELECT target_id, date, amount FROM contribution WHERE kind = 'savings'",
    ),
    listInvestments(db),
    db.getAllAsync<{ target_id: number; date: string; amount: number }>(
      "SELECT target_id, date, amount FROM contribution WHERE kind = 'investment'",
    ),
    dataYears(db),
  ]);
  const flows: MonthFlow[] = [];
  if (range) {
    for (let y = range[0]; y <= range[1]; y++) {
      const months = await yearInputs(db, y);
      months.forEach((m, i) => {
        flows.push({ month: `${y}-${String(i + 1).padStart(2, '0')}`, remaining: monthSummary(m).remaining });
      });
    }
  }
  const gmap = groupContribs(goalRows);
  const imap = groupContribs(invRows);
  return {
    currency: st.currency,
    bankInitial: st.bankInitial,
    flows,
    goals: goals.map((g) => ({
      initial: g.initial,
      interestRate: g.interest_rate,
      startDate: g.start_date,
      contribs: gmap.get(g.id) ?? [],
    })),
    investments: invs.map((i) => ({ initial: i.initial, contribs: imap.get(i.id) ?? [] })),
  };
}

/** Patrimonio (a coste) de los 12 meses de `year`. Los meses futuros quedan en null. */
export async function yearPatrimonio(db: SQLiteDatabase, year: number, asOf: string): Promise<(number | null)[]> {
  const ctx = await patrimonioContext(db);
  return Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`;
    return patrimonioAsOf(month, asOf, ctx)?.total ?? null;
  });
}

/** Patrimonio real de hoy: ahorros (con interés abonado) + inversiones a mercado + cuenta del banco. */
export async function currentPatrimonio(db: SQLiteDatabase): Promise<{
  currency: string;
  savings: number;
  investments: number;
  bank: number;
  total: number;
}> {
  const [st, goals, invs, remaining] = await Promise.all([
    getSettings(db),
    listGoals(db),
    listInvestments(db),
    accumulatedRemaining(db),
  ]);
  const interest: Record<number, number> = {};
  const now = today();
  for (const g of goals) {
    if (g.interest_rate <= 0) continue;
    interest[g.id] = accruedInterest(g.interest_rate, g.initial, await goalContribs(db, g.id), now, g.start_date);
  }
  const savings = savingsTotal(goals, interest);
  const investments = investmentsTotal(invs);
  const bank = bankBalance(st.bankInitial, remaining);
  return { currency: st.currency, savings, investments, bank, total: patrimonioTotal(savings, investments, bank) };
}

/** Restante acumulado de todos los meses con datos (misma cifra que Totales → Total). */
export async function accumulatedRemaining(db: SQLiteDatabase): Promise<number> {
  const range = await dataYears(db);
  if (!range) return 0;
  let remaining = 0;
  for (let y = range[0]; y <= range[1]; y++) {
    remaining += yearSummary((await yearInputs(db, y)).map(monthSummary)).total.remaining;
  }
  return remaining;
}

// --- Ajustes: escritura ---

const setSetting = (db: SQLiteDatabase, key: string, value: string) =>
  db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);

export const setCurrency = (db: SQLiteDatabase, currency: string) => write(() => setSetting(db, 'currency', currency));

/** Preferencia de tema: sistema, claro u oscuro. */
export const setTheme = (db: SQLiteDatabase, theme: ThemePreference) => write(() => setSetting(db, 'theme', theme));

/** Paleta de color. Un valor desconocido se guarda como Azul Cobalto y Grafito. */
export const setPalette = (db: SQLiteDatabase, palette: PaletteId) => write(() => setSetting(db, 'palette', parsePalette(palette)));

/** Offset interno de la cuenta del banco, en céntimos enteros (puede ser negativo). */
export const setBankInitial = (db: SQLiteDatabase, cents: number) =>
  write(() => setSetting(db, 'bank_initial', String(Math.trunc(cents))));

// Nombre repetido: lanza (UNIQUE) y el llamador lo muestra junto al campo.
// category.kind sigue en el esquema (NOT NULL, heredado del 50/30/20) pero ya no se usa: se guarda 'needs'.
// color/icon ausentes o inválidos se sustituyen por la semilla (por nombre o por el orden).
export const addCategory = (db: SQLiteDatabase, name: string, color?: string | null, icon?: string | null) =>
  write(async () => {
    const n = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM category');
    const look = categoryAppearance({ name, color, icon, sort: n?.n ?? 0 });
    await db.runAsync(
      "INSERT INTO category (name, kind, sort, color, icon) VALUES (?, 'needs', (SELECT COALESCE(MAX(sort), 0) + 1 FROM category), ?, ?)",
      name,
      look.color,
      look.icon,
    );
  });

export const updateCategory = (db: SQLiteDatabase, id: number, name: string, color: string, icon: string) =>
  write(async () => {
    const look = categoryAppearance({ name, color, icon });
    await db.runAsync('UPDATE category SET name = ?, color = ?, icon = ? WHERE id = ?', name, look.color, look.icon, id);
  });

/** Sus gastos quedan sin categoría (ON DELETE SET NULL). */
export const deleteCategory = (db: SQLiteDatabase, id: number) => write(() => db.runAsync('DELETE FROM category WHERE id = ?', id));

/** Plantillas de factura, activas y terminadas. */
export const listAllBills = (db: SQLiteDatabase) =>
  db.getAllAsync<Omit<Bill, 'payment_amount' | 'paid'>>('SELECT id, concept, budget, start_month, end_month FROM bill ORDER BY id');

/** Reabre la factura (end_month = NULL) si terminó hace poco; si es antigua, inserta una copia desde este mes y deja la vieja como histórico. */
export const reactivateBill = (db: SQLiteDatabase, id: number) =>
  tx(db, async () => {
    const b = await db.getFirstAsync<{ concept: string; budget: number; end_month: string | null }>(
      'SELECT concept, budget, end_month FROM bill WHERE id = ?',
      id,
    );
    if (!b || b.end_month === null) return;
    if (reactivationPlan(b.end_month, currentMonth()) === 'reopen') {
      await db.runAsync('UPDATE bill SET end_month = NULL WHERE id = ?', id);
    } else {
      await db.runAsync('INSERT INTO bill (concept, budget, start_month, end_month) VALUES (?, ?, ?, NULL)', b.concept, b.budget, currentMonth());
    }
  });

// --- Exportar ---

export const BACKUP_TABLES = ['settings', 'category', 'income', 'bill', 'bill_payment', 'expense', 'savings_goal', 'investment', 'debt', 'contribution'] as const;

/** Volcado de todas las tablas + metadatos; las lecturas van en la cola de escritura para no mezclar una tx a medias. */
export const backupData = (db: SQLiteDatabase) =>
  write(async () => {
    const v = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    const tables: Record<string, unknown[]> = {};
    for (const t of BACKUP_TABLES) tables[t] = await db.getAllAsync(`SELECT * FROM ${t}`);
    return { app: 'mny', schema: v?.user_version ?? 0, exported_at: new Date().toISOString(), tables };
  });

// Orden inverso al de inserción: primero los hijos (FK activas).
const WIPE = ['contribution', 'bill_payment', 'expense', 'income', 'bill', 'savings_goal', 'investment', 'debt'];

/** Importación del Excel: reemplaza datos en UNA transacción. Conserva ajustes (salvo la moneda del Excel) y categorías (crea las que falten). */
export const applyImport = (db: SQLiteDatabase, plan: ImportPlan) =>
  tx(db, async () => {
    for (const t of WIPE) await db.runAsync(`DELETE FROM ${t}`);
    const ins = async (sql: string, ...p: (string | number | null)[]) => (await db.runAsync(sql, ...p)).lastInsertRowId;

    const cat = new Map((await db.getAllAsync<{ id: number; name: string }>('SELECT id, name FROM category')).map((c) => [norm(c.name), c.id]));
    for (const c of plan.categoriesNeeded) {
      if (!cat.has(norm(c.name))) {
        const look = categoryAppearance({ name: c.name, sort: cat.size });
        cat.set(
          norm(c.name),
          await ins(
            "INSERT INTO category (name, kind, sort, color, icon) VALUES (?, 'needs', (SELECT COALESCE(MAX(sort), 0) + 1 FROM category), ?, ?)",
            c.name,
            look.color,
            look.icon,
          ),
        );
      }
    }

    for (const i of plan.incomes) await ins('INSERT INTO income (month, concept, budget, amount) VALUES (?, ?, ?, ?)', i.month, i.concept, i.budget, i.amount);
    const bills: number[] = [];
    for (const b of plan.bills)
      bills.push(await ins('INSERT INTO bill (concept, budget, start_month, end_month) VALUES (?, ?, ?, ?)', b.concept, b.budget, b.start_month, b.end_month));
    for (const p of plan.payments)
      await ins('INSERT INTO bill_payment (bill_id, month, amount, date, paid) VALUES (?, ?, ?, ?, ?)', bills[p.bill], p.month, p.amount, p.date, p.paid);
    for (const e of plan.expenses)
      await ins('INSERT INTO expense (date, concept, amount, category_id) VALUES (?, ?, ?, ?)', e.date, e.concept, e.amount, e.category ? (cat.get(norm(e.category)) ?? null) : null);
    const goals: number[] = [];
    for (const g of plan.goals) goals.push(await ins('INSERT INTO savings_goal (name, target, min_monthly, initial, interest_rate) VALUES (?, ?, ?, ?, 0)', g.name, g.target, g.min_monthly, g.initial));
    const invs: number[] = [];
    for (const v of plan.investments)
      invs.push(await ins('INSERT INTO investment (name, initial, monthly, current_value, value_date) VALUES (?, ?, ?, ?, ?)', v.name, v.initial, v.monthly, v.current_value, v.value_date));
    for (const d of plan.debts)
      await ins('INSERT INTO debt (name, principal, min_payment, annual_rate, start_date) VALUES (?, ?, ?, ?, ?)', d.name, d.principal, d.min_payment, d.annual_rate, d.start_date);
    for (const c of plan.contributions)
      await ins('INSERT INTO contribution (date, kind, target_id, amount) VALUES (?, ?, ?, ?)', c.date, c.kind, (c.kind === 'savings' ? goals : invs)[c.target], c.amount);
    if (plan.currency) await setSetting(db, 'currency', plan.currency);
  });

/** Restaura una copia JSON: valida antes de tocar nada y reemplaza TODAS las tablas (ids originales) en una transacción. */
export const restoreBackup = (db: SQLiteDatabase, json: unknown) =>
  tx(db, async () => {
    const v = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    const backup = validateBackup(json, BACKUP_TABLES, v?.user_version ?? 0);
    for (const t of [...BACKUP_TABLES].reverse()) await db.runAsync(`DELETE FROM ${t}`);
    for (const t of BACKUP_TABLES)
      for (const row of backup.tables[t]) {
        // Copias anteriores a v9 no traen color ni icono: se rellenan aquí, sin pisar un valor válido.
        const data = t === 'category' ? withCategoryDefaults(row) : row;
        const cols = Object.keys(data);
        if (!cols.length) continue;
        await db.runAsync(
          `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
          ...cols.map((c) => data[c as keyof typeof data]),
        );
      }
    // Copias anteriores a v6 no traen el offset de la cuenta: se deja a 0.
    await db.runAsync("INSERT OR IGNORE INTO settings (key, value) VALUES ('bank_initial', '0')");
    await db.runAsync("INSERT OR IGNORE INTO settings (key, value) VALUES ('currency', '€')");
    // Copias anteriores a v8 no traen la preferencia de tema: se sigue el sistema.
    await db.runAsync("INSERT OR IGNORE INTO settings (key, value) VALUES ('theme', 'system')");
    // Copias anteriores a v10 no traen paleta: Azul Cobalto y Grafito. Un valor desconocido se sustituye.
    await db.runAsync("INSERT OR IGNORE INTO settings (key, value) VALUES ('palette', 'cobalto')");
    const stored = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'palette'");
    const palette = parsePalette(stored?.value);
    if (stored?.value !== palette) await db.runAsync("UPDATE settings SET value = ? WHERE key = 'palette'", palette);
  });

/** Movimientos para el CSV: [fecha, tipo, concepto, categoría/destino, importe en céntimos]. */
export async function movements(db: SQLiteDatabase): Promise<[string, string, string, string, number][]> {
  const rows = await db.getAllAsync<{ date: string; tipo: string; concept: string; dest: string | null; amount: number; id: number }>(
    `SELECT e.date AS date, 'Gasto' AS tipo, e.concept AS concept, c.name AS dest, e.amount AS amount, e.id AS id
       FROM expense e LEFT JOIN category c ON c.id = e.category_id
     UNION ALL
     SELECT COALESCE(p.date, p.month || '-01'), 'Factura', b.concept, NULL, p.amount, p.id
       FROM bill_payment p JOIN bill b ON b.id = p.bill_id
     UNION ALL
     SELECT month || '-01', 'Ingreso', concept, NULL, amount, id FROM income WHERE amount <> 0
     UNION ALL
     SELECT c.date, CASE c.kind WHEN 'savings' THEN 'Ahorro' WHEN 'investment' THEN 'Inversión' ELSE 'Deuda' END,
            COALESCE(g.name, i.name, d.name, ''), COALESCE(g.name, i.name, d.name), c.amount, c.id
       FROM contribution c
       LEFT JOIN savings_goal g ON c.kind = 'savings' AND g.id = c.target_id
       LEFT JOIN investment i ON c.kind = 'investment' AND i.id = c.target_id
       LEFT JOIN debt d ON c.kind = 'debt' AND d.id = c.target_id
     ORDER BY 1, 2, 6`,
  );
  return rows.map((r) => [r.date, r.tipo, r.concept, r.dest ?? '', r.amount]);
}
