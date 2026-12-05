import { DomainValidationError } from '../../../shared/domain/errors/domain.errors';
import type { IsoDate } from '../../../shared/domain/value-objects/iso-date.vo';

/**
 * Tienda/comercio donde se compran los productos.
 */
export interface Store {
  readonly id: string;
  readonly name: string;
  readonly website?: string;
  readonly phone?: string;
  readonly email?: string;
  readonly address?: string;
  readonly createdAt: IsoDate;
}

/**
 * Campos de `Store` modificables tras su creación. `id` y `createdAt` son
 * inmutables.
 */
export type StoreUpdatableFields =
  | 'name'
  | 'website'
  | 'phone'
  | 'email'
  | 'address';

/** Cambios parciales aplicables con `updateStore`. */
export type StoreChanges = Partial<Pick<Store, StoreUpdatableFields>>;

/**
 * Normaliza un campo opcional: recorta espacios y convierte las cadenas
 * vacías (o solo espacios) en `undefined`.
 */
function normalizeOptionalString(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Factoría de `Store`.
 *
 * - Valida que `name` no esté vacío (tras recortar espacios).
 * - Normaliza los campos opcionales: recorta espacios y las cadenas vacías
 *   quedan como `undefined` (nunca se persisten como `''`).
 */
export function createStore(store: Store): Store {
  const name = store.name.trim();
  if (name.length === 0) {
    throw new DomainValidationError("'name' no puede estar vacío.", 'name');
  }

  return {
    id: store.id,
    name,
    website: normalizeOptionalString(store.website),
    phone: normalizeOptionalString(store.phone),
    email: normalizeOptionalString(store.email),
    address: normalizeOptionalString(store.address),
    createdAt: store.createdAt,
  };
}

/**
 * Devuelve una nueva `Store` aplicando `changes` sobre `store` (inmutabilidad:
 * no muta la original). La validación y normalización se delegan en
 * `createStore`.
 *
 * Contrato de los campos opcionales:
 * - Omitirlos (o pasar `undefined`) conserva el valor actual.
 * - Pasar una cadena con contenido la establece (recortada).
 * - Pasar una cadena vacía o de espacios BORRA el valor.
 */
export function updateStore(store: Store, changes: StoreChanges): Store {
  return createStore({
    id: store.id,
    name: (changes.name ?? store.name).trim(),
    website:
      changes.website === undefined
        ? store.website
        : normalizeOptionalString(changes.website),
    phone:
      changes.phone === undefined
        ? store.phone
        : normalizeOptionalString(changes.phone),
    email:
      changes.email === undefined
        ? store.email
        : normalizeOptionalString(changes.email),
    address:
      changes.address === undefined
        ? store.address
        : normalizeOptionalString(changes.address),
    createdAt: store.createdAt,
  });
}
