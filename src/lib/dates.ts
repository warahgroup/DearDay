/** Calendar dates are plain local 'YYYY-MM-DD' strings. Instants are UTC ISO strings. */

const pad = (n: number) => String(n).padStart(2, '0');

export const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toISODate(new Date());

export function fromISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = fromISODate(s);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/** Moves by whole months and keeps the day, using the last day when a month is shorter. */
export function addMonths(s: string, n: number): string {
  const [y, m, day] = s.split('-').map(Number);
  const first = new Date(y, m - 1 + n, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return toISODate(new Date(first.getFullYear(), first.getMonth(), Math.min(day, last)));
}

export const daysBetween = (a: string, b: string) =>
  Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 86_400_000);
const ymd = (s: string): [number, number, number] => {
  const [y, m, d] = s.split('-').map(Number);
  return [y, m - 1, d];
};

export const startOfWeek = (s: string, weekStart: 0 | 1) => addDays(s, -((fromISODate(s).getDay() - weekStart + 7) % 7));
export const startOfMonth = (s: string) => s.slice(0, 8) + '01';

/** Six weeks is the most any month needs; only the weeks actually used are returned. */
export function monthGrid(s: string, weekStart: 0 | 1): string[] {
  const first = startOfMonth(s);
  const start = startOfWeek(first, weekStart);
  const end = addDays(addMonths(first, 1), -1);
  const weeks = Math.ceil((daysBetween(start, end) + 1) / 7);
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
}

export const localTime = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const localDateOf = (iso: string) => toISODate(new Date(iso));

export function toInstant(date: string, time: string): string {
  const [h, m] = time.split(':').map(Number);
  const d = fromISODate(date);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

const fmt = (opts: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat(undefined, opts);
  return (s: string) => f.format(s.length === 10 ? fromISODate(s) : new Date(s));
};
export const fmtLong = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const fmtDay = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
export const fmtDate = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
export const fmtDayMonth = fmt({ day: 'numeric', month: 'long' });
export const fmtMonth = fmt({ month: 'long', year: 'numeric' });
export const fmtMonthName = fmt({ month: 'long' });
export const fmtMonthShort = fmt({ month: 'short' });
export const fmtWeekday = fmt({ weekday: 'long' });
export const fmtWeekdayShort = fmt({ weekday: 'short' });
export const fmtTime = fmt({ hour: 'numeric', minute: '2-digit' });
export const fmtDateTime = fmt({ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function relativeDay(s: string): string {
  const n = daysBetween(today(), s);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return fmtWeekday(s);
  return fmtDay(s);
}

export function fmtDuration(seconds: number | null | undefined) {
  const s = Math.max(0, Math.round(seconds ?? 0));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}
export function fmtBytes(n: number) {
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}
