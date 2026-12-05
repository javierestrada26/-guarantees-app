import { DomainValidationError } from '../../../shared/domain/errors/domain.errors';
import {
  addMonths,
  assertIsoDate,
  daysBetween,
  type IsoDate,
} from '../../../shared/domain/value-objects/iso-date.vo';

export type WarrantyType = 'manufacturer' | 'store' | 'extended';

/**
 * Estado derivado de la garantía. NUNCA se persiste en `Warranty`: se calcula
 * con `getWarrantyStatus(warranty, today, thresholdDays)` en cada uso.
 */
export type WarrantyStatus = 'active' | 'expiring' | 'expired';

export interface Warranty {
  readonly id: string;
  readonly productId: string;
  readonly type: WarrantyType;
  readonly provider: string;
  readonly startDate: IsoDate;
  readonly durationMonths: number; // entero 1..240
  /** Calculado: siempre `addMonths(startDate, durationMonths)`. */
  readonly endDate: IsoDate;
  readonly policyNumber?: string;
  readonly coverage?: string;
  readonly contactPhone?: string;
  readonly contactEmail?: string;
  readonly isArchived: boolean;
  readonly createdAt: IsoDate;
  readonly updatedAt: IsoDate;
}

/**
 * Datos para crear una garantía. Excluye `endDate` porque es un campo
 * derivado: lo calcula la factoría, nunca el llamador.
 */
export type WarrantyInput = Omit<Warranty, 'endDate'>;

/**
 * Campos de `Warranty` modificables tras su creación. `id`, `productId`,
 * `createdAt` y `endDate` (derivado) son inmutables.
 */
export type WarrantyUpdatableFields =
  | 'type'
  | 'provider'
  | 'startDate'
  | 'durationMonths'
  | 'policyNumber'
  | 'coverage'
  | 'contactPhone'
  | 'contactEmail'
  | 'isArchived'
  | 'updatedAt';

/** Cambios parciales aplicables con `updateWarranty`. */
export type WarrantyChanges = Partial<Pick<Warranty, WarrantyUpdatableFields>>;

/** Rango permitido de duración en meses. */
const MIN_WARRANTY_MONTHS = 1;
const MAX_WARRANTY_MONTHS = 240;

/**
 * Normaliza un campo opcional: recorta espacios y convierte las cadenas
 * vacías (o solo espacios) en `undefined`.
 */
function normalizeOptionalString(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Fecha de fin de garantía: `addMonths(startDate, durationMonths)`.
 * Si el día no existe en el mes destino se ajusta al último día del mes.
 */
export function calculateWarrantyEndDate(
  startDate: IsoDate,
  durationMonths: number,
): IsoDate {
  return addMonths(startDate, durationMonths);
}

/**
 * Estado derivado de la garantía respecto a `today`:
 * - `'expired'` si `today > warranty.endDate`.
 * - `'expiring'` si `daysBetween(today, warranty.endDate) <= thresholdDays`.
 * - `'active'` en cualquier otro caso.
 */
export function getWarrantyStatus(
  warranty: Warranty,
  today: IsoDate,
  thresholdDays: number,
): WarrantyStatus {
  // `daysBetween(endDate, today) > 0` equivale a `today > endDate`.
  if (daysBetween(warranty.endDate, today) > 0) {
    return 'expired';
  }
  if (daysBetween(today, warranty.endDate) <= thresholdDays) {
    return 'expiring';
  }
  return 'active';
}

/**
 * Factoría de `Warranty`. Valida:
 * - `durationMonths` entero en el rango 1–240.
 * - `startDate >= productPurchaseDate` (la garantía no puede empezar antes
 *   de la compra del producto).
 *
 * Calcula `endDate` automáticamente y normaliza los campos opcionales de
 * texto (recorte y '' -> undefined).
 */
export function createWarranty(
  warranty: WarrantyInput,
  productPurchaseDate: IsoDate,
): Warranty {
  assertIsoDate(warranty.startDate, 'startDate');
  assertIsoDate(productPurchaseDate, 'productPurchaseDate');

  if (
    !Number.isInteger(warranty.durationMonths) ||
    warranty.durationMonths < MIN_WARRANTY_MONTHS ||
    warranty.durationMonths > MAX_WARRANTY_MONTHS
  ) {
    throw new DomainValidationError(
      `'durationMonths' debe ser un entero entre ${MIN_WARRANTY_MONTHS} y ${MAX_WARRANTY_MONTHS}, se recibió ${warranty.durationMonths}.`,
      'durationMonths',
    );
  }

  if (daysBetween(productPurchaseDate, warranty.startDate) < 0) {
    throw new DomainValidationError(
      `'startDate' (${warranty.startDate}) no puede ser anterior a la fecha de compra del producto (${productPurchaseDate}).`,
      'startDate',
    );
  }

  return {
    ...warranty,
    provider: warranty.provider.trim(),
    policyNumber: normalizeOptionalString(warranty.policyNumber),
    coverage: normalizeOptionalString(warranty.coverage),
    contactPhone: normalizeOptionalString(warranty.contactPhone),
    contactEmail: normalizeOptionalString(warranty.contactEmail),
    endDate: calculateWarrantyEndDate(warranty.startDate, warranty.durationMonths),
  };
}

/**
 * Devuelve una nueva `Warranty` aplicando `changes` sobre `warranty`
 * (inmutabilidad: no muta la original). Revalida contra la fecha de compra
 * del producto y recalcula `endDate` a partir del `startDate` y
 * `durationMonths` resultantes.
 *
 * Contrato de los campos opcionales de texto: omitirlos (o `undefined`)
 * conserva el valor; una cadena con contenido la establece (recortada); una
 * cadena vacía o de espacios la BORRA.
 */
export function updateWarranty(
  warranty: Warranty,
  changes: WarrantyChanges,
  productPurchaseDate: IsoDate,
): Warranty {
  return createWarranty(
    {
      id: warranty.id,
      productId: warranty.productId,
      type: changes.type ?? warranty.type,
      provider: changes.provider ?? warranty.provider,
      startDate: changes.startDate ?? warranty.startDate,
      durationMonths: changes.durationMonths ?? warranty.durationMonths,
      policyNumber:
        changes.policyNumber === undefined
          ? warranty.policyNumber
          : normalizeOptionalString(changes.policyNumber),
      coverage:
        changes.coverage === undefined
          ? warranty.coverage
          : normalizeOptionalString(changes.coverage),
      contactPhone:
        changes.contactPhone === undefined
          ? warranty.contactPhone
          : normalizeOptionalString(changes.contactPhone),
      contactEmail:
        changes.contactEmail === undefined
          ? warranty.contactEmail
          : normalizeOptionalString(changes.contactEmail),
      isArchived: changes.isArchived ?? warranty.isArchived,
      createdAt: warranty.createdAt,
      updatedAt: changes.updatedAt ?? warranty.updatedAt,
    },
    productPurchaseDate,
  );
}
