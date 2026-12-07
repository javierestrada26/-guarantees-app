import type { IsoDate } from '@/shared/domain/value-objects/iso-date.vo';
import type { CurrencyCode, Money } from '@/shared/domain/value-objects/money.vo';

/** Abreviaturas de mes del prototipo: `19 nov 2026`. */
const MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

/**
 * Prefijo y locale por moneda (tabla de la SPEC 11). COP, ARS y PEN no
 * aparecen en la tabla; se les asigna el equivalente regional natural.
 */
const CURRENCY_FORMAT: Record<
  CurrencyCode,
  { readonly prefix: string; readonly locale: string }
> = {
  CLP: { prefix: '$', locale: 'es-CL' },
  USD: { prefix: 'US$', locale: 'en-US' },
  EUR: { prefix: '€', locale: 'es-ES' },
  MXN: { prefix: 'MX$', locale: 'es-MX' },
  COP: { prefix: 'CO$', locale: 'es-CO' },
  ARS: { prefix: 'AR$', locale: 'es-AR' },
  PEN: { prefix: 'S/', locale: 'es-PE' },
};

/** Fecha ISO → `19 nov 2026` (mismo formato que el prototipo). */
export function formatIsoDate(date: IsoDate): string {
  const [year, month, day] = date.split('-');
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`;
}

/** Moneda sin decimales: `$4.049.940`, `US$1,299,990` (SPEC 11). */
export function formatMoney(money: Money): string {
  const { prefix, locale } = CURRENCY_FORMAT[money.currency];
  const amount = Math.round(money.amountCents / 100);
  return `${prefix}${amount.toLocaleString(locale)}`;
}

/**
 * Texto de vencimiento (SPEC 11):
 * negativos `hace X d` · cero `hoy` · hasta 60 `en X d` · más `en X m`
 * con `X = round(days / 30)`.
 */
export function formatDueText(daysLeft: number): string {
  if (daysLeft < 0) {
    return `hace ${-daysLeft} d`;
  }
  if (daysLeft === 0) {
    return 'hoy';
  }
  if (daysLeft <= 60) {
    return `en ${daysLeft} d`;
  }
  return `en ${Math.round(daysLeft / 30)} m`;
}
