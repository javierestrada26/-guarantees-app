import {
  openClaim,
  updateClaimStatus,
  type Claim,
  type ClaimStatus,
} from '../../domain/entities/claim.entity';
import {
  createWarranty,
  type Warranty,
  type WarrantyType,
} from '../../../warranties/domain/entities/warranty.entity';

/**
 * Fila de la tabla `claims` tal como se almacena en SQLite.
 *
 * Las columnas usan `snake_case`; el dominio conserva su `camelCase`.
 * Los opcionales del dominio se persisten como `NULL` y las fechas como
 * `TEXT` `YYYY-MM-DD` sin cambiar su formato.
 */
export interface ClaimRow {
  readonly id: string;
  readonly warranty_id: string;
  readonly issue: string;
  readonly status: ClaimStatus;
  readonly ticket_number: string | null;
  readonly opened_at: string;
  readonly resolved_at: string | null;
  readonly resolution: string | null;
  readonly updated_at: string;
}

/**
 * Fila de las lecturas del repositorio: `ClaimRow` más las columnas de
 * la garantía unida mediante `INNER JOIN` con prefijo `warranty_` y la
 * fecha de compra del producto unida
 * (`products.purchase_date AS product_purchase_date`).
 *
 * El `id` de la garantía unida no se duplica con un alias propio:
 * coincide con `warranty_id` por la condición del `INNER JOIN`
 * (`claims.warranty_id = warranties.id`).
 */
export interface ClaimQueryRow extends ClaimRow {
  readonly product_purchase_date: string;
  readonly warranty_product_id: string;
  readonly warranty_type: WarrantyType;
  readonly warranty_provider: string;
  readonly warranty_start_date: string;
  readonly warranty_duration_months: number;
  readonly warranty_end_date: string;
  readonly warranty_policy_number: string | null;
  readonly warranty_coverage: string | null;
  readonly warranty_contact_phone: string | null;
  readonly warranty_contact_email: string | null;
  readonly warranty_is_archived: 0 | 1;
  readonly warranty_created_at: string;
  readonly warranty_updated_at: string;
}

/**
 * Reconstruye la `Warranty` unida a partir de las columnas `warranty_*`
 * de la fila de lectura.
 *
 * Pasa por `createWarranty` con la fecha de compra unida: valida las
 * invariantes en runtime y RECALCULA el `endDate` (la columna
 * `warranty_end_date` almacenada se ignora; nunca es la fuente de
 * verdad en runtime).
 */
function toJoinedWarranty(row: ClaimQueryRow): Warranty {
  return createWarranty(
    {
      id: row.warranty_id,
      productId: row.warranty_product_id,
      type: row.warranty_type,
      provider: row.warranty_provider,
      startDate: row.warranty_start_date,
      durationMonths: row.warranty_duration_months,
      policyNumber: row.warranty_policy_number ?? undefined,
      coverage: row.warranty_coverage ?? undefined,
      contactPhone: row.warranty_contact_phone ?? undefined,
      contactEmail: row.warranty_contact_email ?? undefined,
      isArchived: row.warranty_is_archived === 1,
      createdAt: row.warranty_created_at,
      updatedAt: row.warranty_updated_at,
    },
    row.product_purchase_date,
  );
}

/**
 * Convierte una fila de lectura de `claims` en una entidad de dominio.
 *
 * La rehidratación reutiliza las factorías del dominio en dos pasos:
 *
 * 1. `openClaim` con la garantía unida reconstruida y umbral `0`
 *    (deliberado: el umbral solo distingue `active` de `expiring`,
 *    nunca afecta a la comprobación de expiración). Una fila histórica
 *    cuya garantía ya estuviera expirada en `opened_at` se trata como
 *    corrupta y propaga su `DomainValidationError` sin valores de
 *    fallback.
 * 2. `updateClaimStatus` lleva la reclamación al estado almacenado:
 *    exige `resolved_at` en los estados finales (propagando su error si
 *    falta) y limpia los campos de cierre en `open`/`in_progress`.
 *
 * Ningún paso devuelve la fila mediante un cast directo de TypeScript:
 * los tipos no validan datos persistidos en runtime.
 */
export function toClaim(row: ClaimQueryRow): Claim {
  const warranty = toJoinedWarranty(row);

  const opened = openClaim(
    {
      id: row.id,
      warrantyId: row.warranty_id,
      issue: row.issue,
      ticketNumber: row.ticket_number ?? undefined,
      openedAt: row.opened_at,
      updatedAt: row.updated_at,
    },
    warranty,
    0,
  );

  return updateClaimStatus(opened, {
    status: row.status,
    resolvedAt: row.resolved_at ?? undefined,
    resolution: row.resolution ?? undefined,
    updatedAt: row.updated_at,
  });
}

/**
 * Convierte una entidad de dominio en una fila de `claims`.
 *
 * Los opcionales ausentes producen `NULL`: una reclamación abierta
 * persiste `resolved_at` y `resolution` a `NULL`, igual que el
 * `ticket_number` opcional.
 */
export function toClaimRow(claim: Claim): ClaimRow {
  return {
    id: claim.id,
    warranty_id: claim.warrantyId,
    issue: claim.issue,
    status: claim.status,
    ticket_number: claim.ticketNumber ?? null,
    opened_at: claim.openedAt,
    resolved_at: claim.resolvedAt ?? null,
    resolution: claim.resolution ?? null,
    updated_at: claim.updatedAt,
  };
}
