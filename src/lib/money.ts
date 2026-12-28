// Importes en céntimos enteros. Sin imports: corre bajo `node --test`.

/** Evalúa "1,8+1+(2*3)" → céntimos. Inválido o división por cero → null. */
export function parseAmount(input: string): number | null {
  const s = input.replace(/\s+/g, '').replace(/^=/, '');
  if (!s || s.length > 200) return null; // evita desbordar la pila con "((((…"

  let i = 0;

  // Cada nivel devuelve number | null (null = error).
  const expr = (): number | null => {
    let v = term();
    while (v !== null && (s[i] === '+' || s[i] === '-')) {
      const op = s[i++];
      const r = term();
      if (r === null) return null;
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  const term = (): number | null => {
    let v = unary();
    while (v !== null && (s[i] === '*' || s[i] === '/')) {
      const op = s[i++];
      const r = unary();
      if (r === null) return null;
      if (op === '/' && r === 0) return null;
      v = op === '*' ? v * r : v / r;
    }
    return v;
  };
  const unary = (): number | null => {
    if (s[i] === '-') { i++; const v = unary(); return v === null ? null : -v; }
    if (s[i] === '+') { i++; return unary(); }
    return atom();
  };
  const atom = (): number | null => {
    if (s[i] === '(') {
      i++;
      const v = expr();
      if (v === null || s[i] !== ')') return null;
      i++;
      return v;
    }
    const rest = s.slice(i);
    // "1.234,56": puntos de miles (+ decimales con coma). Si no, decimal con coma o punto ("1,8", "1.5", "12.34").
    const g = /^\d{1,3}(?:\.\d{3})+(?!\d)(?:,\d+)?/.exec(rest);
    if (g) {
      i += g[0].length;
      return Number(g[0].replace(/\./g, '').replace(',', '.'));
    }
    const m = /^(?:\d+[.,]?\d*|[.,]\d+)/.exec(rest);
    if (!m) return null;
    i += m[0].length;
    return Number(m[0].replace(',', '.'));
  };

  const v = expr();
  if (v === null || i !== s.length || !Number.isFinite(v)) return null;
  const c = Number((v * 100).toPrecision(12)); // quita ruido binario (2.175*100)
  return Math.sign(c) * Math.round(Math.abs(c)) + 0; // mitades lejos de 0; +0 evita -0
}

function group(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** 123456 → "1.234,56 €" ; -580 → "-5,80 €" */
export function formatMoney(cents: number, currency = '€'): string {
  if (!Number.isFinite(cents)) return '—';
  const abs = Math.abs(Math.round(cents));
  const body = `${group(Math.floor(abs / 100))},${String(abs % 100).padStart(2, '0')}`;
  return `${cents < 0 && abs > 0 ? '-' : ''}${body}\u00A0${currency}`;
}

/** Como `formatMoney`, con "+" delante si el importe es positivo. El 0 y los no finitos no llevan signo. */
export function formatSignedMoney(cents: number, currency = '€'): string {
  const s = formatMoney(cents, currency);
  return Number.isFinite(cents) && cents > 0 ? `+${s}` : s;
}

/** 1299 → "12,99" (para editar en un campo) */
export function centsToInput(cents: number): string {
  const abs = Math.abs(Math.round(cents));
  return `${cents < 0 && abs > 0 ? '-' : ''}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}

/** Inserta `ins` sustituyendo la selección [start,end) de `text`; `pos` = posición del cursor tras lo insertado. */
export function insertAt(text: string, ins: string, start: number, end: number): { text: string; pos: number } {
  const a = Math.max(0, Math.min(start, end, text.length));
  const b = Math.min(text.length, Math.max(start, end));
  return { text: text.slice(0, a) + ins + text.slice(b), pos: a + ins.length };
}

/**
 * Unidades / participaciones: "2,34812" o "2.34812". Sin miles ni expresiones.
 * Vacío o inválido → null. Admite 0; el llamador decide si 0 vale.
 */
export function parseUnits(input: string): number | null {
  const s = input.trim().replace(/\s+/g, '');
  if (!s || !/^(?:\d+[.,]?\d*|[.,]\d+)$/.test(s)) return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** 2.34812 → "2,34812" (hasta 8 decimales, sin ceros de más). */
export function unitsToInput(n: number): string {
  if (!Number.isFinite(n)) return '';
  const s = n.toFixed(8).replace(/\.?0+$/, '');
  return (s === '' || s === '-' ? '0' : s).replace('.', ',');
}

/** Unidades para mostrar: es-ES, hasta 6 decimales. */
export function formatUnits(n: number): string {
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('es-ES', { maximumFractionDigits: 6 });
}

/** 0.083 → "+8,3 %" ; -0.0001 → "0,0 %" ; signed=false → sin "+" (p. ej. progreso). Redondea a 1 decimal. */
export function formatPct(x: number, signed = true): string {
  if (!Number.isFinite(x)) return '—';
  const t = Math.round(Math.abs(x) * 1000); // décimas de %
  const sign = t === 0 ? '' : x < 0 ? '-' : signed ? '+' : '';
  return `${sign}${Math.floor(t / 10)},${t % 10} %`;
}
