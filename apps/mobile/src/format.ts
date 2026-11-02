/**
 * Formatting and timezone helpers.
 * All business dates are displayed in Asia/Jakarta (WIB, UTC+7) and stored as UTC.
 */

export const TIMEZONE = "Asia/Jakarta";
export const WIB_OFFSET_MINUTES = 7 * 60;

const idrFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

export function formatIDR(value: number | null | undefined): string {
  return idrFormatter.format(Math.round(Number(value ?? 0)));
}

export function formatNumber(value: number | null | undefined): string {
  return numberFormatter.format(Number(value ?? 0));
}

export function formatQty(value: number | null | undefined): string {
  const qty = Number(value ?? 0);
  if (Number.isInteger(qty)) return String(qty);
  return qty.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function wibParts(date: Date = new Date()) {
  const shifted = new Date(date.getTime() + WIB_OFFSET_MINUTES * 60_000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    weekday: shifted.getUTCDay(),
  };
}

/** "2026-10-21" in WIB */
export function wibDateKey(date: Date = new Date()): string {
  const p = wibParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** "2026-10" in WIB */
export function wibMonthKey(date: Date = new Date()): string {
  const p = wibParts(date);
  return `${p.year}-${pad(p.month)}`;
}

/** "2026" in WIB */
export function wibYearKey(date: Date = new Date()): string {
  return String(wibParts(date).year);
}

export function wibDayRange(dateKey: string): { start: Date; end: Date } {
  const start = new Date(`${dateKey}T00:00:00+07:00`);
  return { start, end: new Date(start.getTime() + 86_400_000) };
}

export function wibMonthRange(monthKey: string): { start: Date; end: Date } {
  const [year, month] = monthKey.split("-").map(Number);
  const start = new Date(`${monthKey}-01T00:00:00+07:00`);
  const next = month === 12 ? `${year + 1}-01` : `${year}-${pad(month + 1)}`;
  return { start, end: new Date(`${next}-01T00:00:00+07:00`) };
}

export function wibYearRange(yearKey: string): { start: Date; end: Date } {
  return {
    start: new Date(`${yearKey}-01-01T00:00:00+07:00`),
    end: new Date(`${Number(yearKey) + 1}-01-01T00:00:00+07:00`),
  };
}

/** Add days to a date key ("2026-10-21" + 7) keeping WIB calendar semantics. */
export function addDaysToKey(dateKey: string, days: number): string {
  const start = new Date(`${dateKey}T00:00:00+07:00`);
  const shifted = new Date(start.getTime() + days * 86_400_000);
  return wibDateKey(shifted);
}

export function wibWeekStartKey(date: Date = new Date()): string {
  const p = wibParts(date);
  const offset = (p.weekday + 6) % 7; // Monday = 0
  return addDaysToKey(wibDateKey(date), -offset);
}

export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "-";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: TIMEZONE,
  }).format(date);
}

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "-";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: TIMEZONE,
  }).format(date);
}

export function formatTime(value: Date | string | null | undefined): string {
  if (!value) return "-";
  const date = value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: TIMEZONE,
  }).format(date);
}

/** Convert a `datetime-local` value (interpreted as WIB) to a UTC Date. */
export function fromWibInput(value: string | null | undefined): Date | null {
  if (!value) return null;
  const normalised = value.length === 16 ? `${value}:00` : value;
  const date = new Date(`${normalised}+07:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Convert a Date to a `datetime-local` value in WIB. */
export function toWibInput(value: Date | string | null | undefined): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const shifted = new Date(date.getTime() + WIB_OFFSET_MINUTES * 60_000);
  return shifted.toISOString().slice(0, 16);
}

export function toDateInput(value: Date | string | null | undefined): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return wibDateKey(date);
}

/** Percentage helper that never divides by zero. */
export function percent(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 1000) / 10;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
