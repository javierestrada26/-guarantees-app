import {
  createStore,
  type Store,
} from '../../domain/entities/store.entity';

/**
 * Fila de la tabla `stores` tal como se almacena en SQLite.
 *
 * Las columnas usan `snake_case`; el dominio conserva su `camelCase`.
 * Los campos opcionales del dominio se persisten como `NULL` y
 * `created_at` es un `TEXT` con formato `YYYY-MM-DD`.
 */
export interface StoreRow {
  readonly id: string;
  readonly name: string;
  readonly website: string | null;
  readonly phone: string | null;
  readonly email: string | null;
  readonly address: string | null;
  readonly created_at: string;
}

/**
 * Convierte una fila de `stores` en una entidad de dominio.
 *
 * La rehidratación pasa por `createStore`, que valida y normaliza las
 * invariantes en runtime (los tipos de TypeScript no validan datos
 * persistidos). Los `NULL` pasan a `undefined` y, si la fila está
 * corrupta, el `DomainValidationError` de la factoría se propaga sin
 * envolver.
 */
export function toStore(row: StoreRow): Store {
  return createStore({
    id: row.id,
    name: row.name,
    website: row.website ?? undefined,
    phone: row.phone ?? undefined,
    email: row.email ?? undefined,
    address: row.address ?? undefined,
    createdAt: row.created_at,
  });
}

/**
 * Convierte una entidad de dominio en una fila de `stores`.
 *
 * Los opcionales `undefined` se escriben como `NULL` y las fechas se
 * persisten como `TEXT` sin alterar su formato `YYYY-MM-DD`.
 */
export function toStoreRow(store: Store): StoreRow {
  return {
    id: store.id,
    name: store.name,
    website: store.website ?? null,
    phone: store.phone ?? null,
    email: store.email ?? null,
    address: store.address ?? null,
    created_at: store.createdAt,
  };
}
