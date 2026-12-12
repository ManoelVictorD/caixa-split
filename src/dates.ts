/**
 * Datas em UTC puro (sem fuso horário do servidor): toda data é um
 * `YYYY-MM-DD` tratado como dia civil. Dias úteis = segunda a sexta,
 * exceto feriados nacionais listados em data/tax-rates.json.
 */

export function parseDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  // Round-trip (gap 1.4): "2027-02-30" rola para março sem ser NaN.
  if (d.toISOString().slice(0, 10) !== value) return null;
  return d;
}

export function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: Date, n: number): Date {
  const out = new Date(d);
  out.setUTCDate(out.getUTCDate() + n);
  return out;
}

export function isBusinessDay(d: Date, holidays: ReadonlySet<string>): boolean {
  const dow = d.getUTCDay();
  if (dow === 0 || dow === 6) return false;
  return !holidays.has(formatDate(d));
}

/** Soma `n` dias úteis a partir de `d` (n = 0 devolve o próprio dia). */
export function addBusinessDays(d: Date, n: number, holidays: ReadonlySet<string>): Date {
  let out = new Date(d);
  let remaining = n;
  while (remaining > 0) {
    out = addDays(out, 1);
    if (isBusinessDay(out, holidays)) remaining -= 1;
  }
  return out;
}

/** Próximo dia útil a partir de `d` (inclusive). */
export function nextBusinessDay(d: Date, holidays: ReadonlySet<string>): Date {
  let out = new Date(d);
  while (!isBusinessDay(out, holidays)) out = addDays(out, 1);
  return out;
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
