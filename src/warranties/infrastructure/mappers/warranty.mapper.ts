import {
  createWarranty,
  type Warranty,
  type WarrantyType,
} from '../../domain/entities/warranty.entity';

/**
 * Fila de la tabla `warranties` tal como se almacena en SQLite.
 *
 * Las columnas usan `snake_case`; el dominio conserva su `camelCase`.
 * Los opcionales del dominio se persisten como `NULL` y las fechas como
 * `TEXT` `YYYY-MM-DD` sin cambiar su formato. `isArchived` se convierte
 * entre `boolean` del dominio y `INTEGER 0 | 1` de SQLite.
 *
 * `end_date` es una columna derivada (`addMonths(start_date,
 * duration_months)`): se persiste para consulta, pero nunca es la fuente
 * de verdad en runtime — `toWarranty` la recalcula mediante
 * `createWarranty`. `WarrantyStatus` NO se persiste: se calcula con
 * `getWarrantyStatus` en cada uso.
 */
export interface WarrantyRow {
  readonly id: string;
  readonly product_id: string;
  readonly type: WarrantyType;
  readonly provider: string;
  readonly start_date: string;
  readonly duration_months: number;
  readonly end_date: string;
  readonly policy_number: string | null;
  readonly coverage: string | null;
  readonly contact_phone: string | null;
  readonly contact_email: string | null;
  readonly is_archived: 0 | 1;
  readonly created_at: string;
  readonly updated_at: string;
}

/**
 * Fila de las lecturas del repositorio: `WarrantyRow` más la fecha de
 * compra del producto unida mediante `INNER JOIN`
 * (`products.purchase_date AS product_purchase_date`).
 *
 * `createWarranty` la necesita para validar que la garantía no empieza
 * antes de la compra del producto.
 */
export interface WarrantyQueryRow extends WarrantyRow {
  readonly product_purchase_date: string;
}

/**
 * Convierte una fila de lectura de `warranties` en una entidad de
 * dominio.
 *
 * La rehidratación pasa por `createWarranty` con la fecha de compra
 * unida: valida las invariantes en runtime (los tipos de TypeScript no
 * validan datos persistidos) y RECALCULA `endDate` a partir de
 * `startDate` y `durationMonths`, ignorando la columna almacenada.
 * Si la fila está corrupta, el `DomainValidationError` de la factoría se
 * propaga sin envolver.
 */
export function toWarranty(row: WarrantyQueryRow): Warranty {
  return createWarranty(
    {
      id: row.id,
      productId: row.product_id,
      type: row.type,
      provider: row.provider,
      startDate: row.start_date,
      durationMonths: row.duration_months,
      policyNumber: row.policy_number ?? undefined,
      coverage: row.coverage ?? undefined,
      contactPhone: row.contact_phone ?? undefined,
      contactEmail: row.contact_email ?? undefined,
      isArchived: row.is_archived === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    row.product_purchase_date,
  );
}

/**
 * Convierte una entidad de dominio en una fila de `warranties`.
 *
 * Los opcionales ausentes producen `NULL`; `isArchived` produce `1` o
 * `0`; `endDate` se persiste tal cual la calcula el dominio (columna
 * derivada disponible para consultas).
 */
export function toWarrantyRow(warranty: Warranty): WarrantyRow {
  return {
    id: warranty.id,
    product_id: warranty.productId,
    type: warranty.type,
    provider: warranty.provider,
    start_date: warranty.startDate,
    duration_months: warranty.durationMonths,
    end_date: warranty.endDate,
    policy_number: warranty.policyNumber ?? null,
    coverage: warranty.coverage ?? null,
    contact_phone: warranty.contactPhone ?? null,
    contact_email: warranty.contactEmail ?? null,
    is_archived: warranty.isArchived ? 1 : 0,
    created_at: warranty.createdAt,
    updated_at: warranty.updatedAt,
  };
}
