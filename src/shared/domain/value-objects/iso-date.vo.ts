import { DomainValidationError } from '../errors/domain.errors';

/**
 * Fecha en formato ISO 8601 calendario: 'YYYY-MM-DD'.
 *
 * Se interpreta siempre en UTC (sin desfase horario). Todas las funciones de
 * este módulo parsean la fecha en componentes numéricos y operan de forma
 * exclusiva con `Date.UTC`, por lo que son puras y deterministas.
 */
export type IsoDate = string; // 'YYYY-MM-DD'

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const MS_PER_DAY = 86_400_000;

interface ParsedIsoDate {
  readonly year: number; // año completo (ej. 2026)
  readonly monthIndex: number; // 0–11, igual que Date.UTC
  readonly day: number; // 1–31
}

/**
 * Parsea 'YYYY-MM-DD' en componentes numéricos y verifica que sea una fecha
 * calendario real (rechaza '2026-02-30' o '2026-13-01').
 */
function parseIsoDate(value: string): ParsedIsoDate | null {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);

  // Date.UTC normaliza componentes fuera de rango (ej. día 30 de febrero
  // pasa al 2 de marzo), por eso se verifica el ida y vuelta.
  const utc = new Date(Date.UTC(year, monthIndex, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== monthIndex ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, monthIndex, day };
}

/**
 * Igual que `parseIsoDate`, pero lanza `DomainValidationError` si la fecha no
 * es válida. Úsala cuando el resto de la función necesita los componentes.
 */
function parseValidIsoDate(value: string, field: string): ParsedIsoDate {
  const parsed = parseIsoDate(value);
  if (parsed === null) {
    throw new DomainValidationError(
      `Se esperaba una fecha ISO válida 'YYYY-MM-DD', se recibió '${value}'.`,
      field,
    );
  }
  return parsed;
}

function formatIsoDate(year: number, monthIndex: number, day: number): IsoDate {
  return `${String(year).padStart(4, '0')}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Último día (1–31) del mes indicado, considerando años bisiestos.
 */
function lastDayOfMonth(year: number, monthIndex: number): number {
  // El día 0 del mes siguiente es el último día del mes actual.
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

function toUtcMs(date: ParsedIsoDate): number {
  return Date.UTC(date.year, date.monthIndex, date.day);
}

/** Devuelve `true` si `value` es una fecha calendario 'YYYY-MM-DD' válida. */
export function isValidIsoDate(value: string): boolean {
  return parseIsoDate(value) !== null;
}

/** Lanza `DomainValidationError` si `value` no es una `IsoDate` válida. */
export function assertIsoDate(value: string, field = 'date'): void {
  parseValidIsoDate(value, field);
}

/**
 * Suma `months` meses enteros a `date` (UTC, determinista).
 *
 * Si el día de `date` no existe en el mes destino (ej. '2026-01-31' + 1 mes),
 * se ajusta al último día válido del mes destino ('2026-02-28') en lugar de
 * saltar al mes siguiente.
 */
export function addMonths(date: IsoDate, months: number): IsoDate {
  const parsed = parseValidIsoDate(date, 'date');
  if (!Number.isInteger(months)) {
    throw new DomainValidationError(
      `'months' debe ser un entero, se recibió ${months}.`,
      'months',
    );
  }

  const totalMonths = parsed.year * 12 + parsed.monthIndex + months;
  const targetYear = Math.floor(totalMonths / 12);
  // Normaliza a 0–11 incluso si `totalMonths` es negativo.
  const targetMonthIndex = ((totalMonths % 12) + 12) % 12;
  const targetDay = Math.min(
    parsed.day,
    lastDayOfMonth(targetYear, targetMonthIndex),
  );

  return formatIsoDate(targetYear, targetMonthIndex, targetDay);
}

/**
 * Resta `days` días enteros a `date` (UTC, determinista).
 */
export function subtractDays(date: IsoDate, days: number): IsoDate {
  const parsed = parseValidIsoDate(date, 'date');
  if (!Number.isInteger(days)) {
    throw new DomainValidationError(
      `'days' debe ser un entero, se recibió ${days}.`,
      'days',
    );
  }

  const result = new Date(toUtcMs(parsed) - days * MS_PER_DAY);
  return formatIsoDate(
    result.getUTCFullYear(),
    result.getUTCMonth(),
    result.getUTCDate(),
  );
}

/**
 * Días calendario completos entre `from` y `to` (UTC, determinista).
 *
 * Positivo si `to` es posterior a `from`, `0` si son el mismo día y negativo
 * si `to` es anterior.
 */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  const fromMs = toUtcMs(parseValidIsoDate(from, 'from'));
  const toMs = toUtcMs(parseValidIsoDate(to, 'to'));
  // Ambos son medianoche UTC, así que la división es exacta; Math.round
  // solo protege contra errores de coma flotante.
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}
