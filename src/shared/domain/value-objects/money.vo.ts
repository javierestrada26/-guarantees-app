import { DomainValidationError } from '../errors/domain.errors';

/**
 * Monedas soportadas por la aplicación.
 * Fuente de verdad: página 2 del PDF (reemplaza los literales `"assumed": true`).
 */
export type CurrencyCode =
  | 'MXN'
  | 'USD'
  | 'EUR'
  | 'COP'
  | 'ARS'
  | 'CLP'
  | 'PEN';

/**
 * Cantidad monetaria inmutable expresada en centavos (entero >= 0) para
 * evitar errores de coma flotante en aritmética de dinero.
 */
export interface Money {
  readonly amountCents: number; // entero >= 0
  readonly currency: CurrencyCode;
}

/** Lista de códigos de moneda aceptados por `createMoney`. */
export const SUPPORTED_CURRENCIES = [
  'MXN',
  'USD',
  'EUR',
  'COP',
  'ARS',
  'CLP',
  'PEN',
] as const;

/** Type guard: comprueba en runtime que `value` es una moneda soportada. */
export function isSupportedCurrency(value: string): value is CurrencyCode {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(value);
}

/**
 * Factoría de `Money`. Valida las invariantes en runtime (los tipos de
 * TypeScript no existen al leer datos persistidos o serializados):
 * - `amountCents` debe ser un entero mayor o igual que 0.
 * - `currency` debe ser una moneda soportada.
 */
export function createMoney(
  amountCents: number,
  currency: CurrencyCode,
): Money {
  if (!Number.isInteger(amountCents)) {
    throw new DomainValidationError(
      `'amountCents' debe ser un entero, se recibió ${amountCents}.`,
      'amountCents',
    );
  }
  if (amountCents < 0) {
    throw new DomainValidationError(
      `'amountCents' debe ser mayor o igual a 0, se recibió ${amountCents}.`,
      'amountCents',
    );
  }
  if (!isSupportedCurrency(currency)) {
    throw new DomainValidationError(
      `Moneda no soportada: '${currency}'. Monedas soportadas: ${SUPPORTED_CURRENCIES.join(', ')}.`,
      'currency',
    );
  }
  return { amountCents, currency };
}
