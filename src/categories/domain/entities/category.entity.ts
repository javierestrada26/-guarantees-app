import { DomainValidationError } from '../../../shared/domain/errors/domain.errors';
import type { IsoDate } from '../../../shared/domain/value-objects/iso-date.vo';

/**
 * Categoría del catálogo de productos (ej. Electrónica, Hogar).
 *
 * Las categorías del sistema (`isSystem: true`) son semillas inmutables;
 * las creadas por el usuario se validan con la misma factoría.
 */
export interface Category {
  readonly id: string;
  readonly name: string;
  /** Nombre de SF Symbol (iOS); otras plataformas lo mapean en presentación. */
  readonly icon: string;
  /** Color en formato hexadecimal '#RRGGBB'. */
  readonly color: string;
  readonly defaultWarrantyMonths: number;
  readonly isSystem: boolean;
  readonly createdAt: IsoDate;
}

/** Patrón de color hexadecimal '#RRGGBB'. */
const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

/** Rango permitido de meses de garantía por defecto. */
const MIN_WARRANTY_MONTHS = 1;
const MAX_WARRANTY_MONTHS = 240;

/**
 * Fecha de creación fija de las categorías semilla. Son datos inmutables que
 * se siembran una sola vez, así que no necesitan un `Clock`: un valor
 * constante mantiene el módulo puro y el re-sembreado idempotente.
 */
const SYSTEM_CATEGORY_SEED_DATE: IsoDate = '2026-01-01';

/**
 * Factoría de `Category`. Valida las invariantes de negocio:
 * - `name` no vacío (tras recortar espacios).
 * - `color` con formato hexadecimal '#RRGGBB'.
 * - `defaultWarrantyMonths` entero en el rango 1–240.
 */
export function createCategory(category: Category): Category {
  const { name, color, defaultWarrantyMonths } = category;

  if (name.trim().length === 0) {
    throw new DomainValidationError("'name' no puede estar vacío.", 'name');
  }
  if (!HEX_COLOR_PATTERN.test(color)) {
    throw new DomainValidationError(
      `'color' debe ser un color hexadecimal '#RRGGBB', se recibió '${color}'.`,
      'color',
    );
  }
  if (
    !Number.isInteger(defaultWarrantyMonths) ||
    defaultWarrantyMonths < MIN_WARRANTY_MONTHS ||
    defaultWarrantyMonths > MAX_WARRANTY_MONTHS
  ) {
    throw new DomainValidationError(
      `'defaultWarrantyMonths' debe ser un entero entre ${MIN_WARRANTY_MONTHS} y ${MAX_WARRANTY_MONTHS}, se recibió ${defaultWarrantyMonths}.`,
      'defaultWarrantyMonths',
    );
  }

  return category;
}

/**
 * Categorías semilla del sistema (Electrónica, Hogar, Electrodomésticos,
 * Vehículos). Se construyen con `createCategory` para que las invariantes se
 * verifiquen en la carga del módulo.
 *
 * Los ids son deterministas (`category-system-<slug>`) para que el sembrado
 * futuro en la base de datos sea idempotente (upsert por id).
 */
export const SYSTEM_CATEGORY_SEEDS: readonly Category[] = [
  createCategory({
    id: 'category-system-electronica',
    name: 'Electrónica',
    icon: 'tv',
    color: '#5856D6',
    defaultWarrantyMonths: 12,
    isSystem: true,
    createdAt: SYSTEM_CATEGORY_SEED_DATE,
  }),
  createCategory({
    id: 'category-system-hogar',
    name: 'Hogar',
    icon: 'house',
    color: '#34C759',
    defaultWarrantyMonths: 12,
    isSystem: true,
    createdAt: SYSTEM_CATEGORY_SEED_DATE,
  }),
  createCategory({
    id: 'category-system-electrodomesticos',
    name: 'Electrodomésticos',
    icon: 'refrigerator',
    color: '#FF9500',
    defaultWarrantyMonths: 24,
    isSystem: true,
    createdAt: SYSTEM_CATEGORY_SEED_DATE,
  }),
  createCategory({
    id: 'category-system-vehiculos',
    name: 'Vehículos',
    icon: 'car',
    color: '#007AFF',
    defaultWarrantyMonths: 36,
    isSystem: true,
    createdAt: SYSTEM_CATEGORY_SEED_DATE,
  }),
];
