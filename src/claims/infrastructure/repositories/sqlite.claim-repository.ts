import type { SQLiteDatabase } from 'expo-sqlite';
import type { Claim } from '../../domain/entities/claim.entity';
import type { ClaimRepository } from '../../domain/repositories/claim.repository';
import { toClaim, toClaimRow, type ClaimQueryRow } from '../mappers/claim.mapper';

/**
 * Columnas de la garantía unida con prefijo `warranty_` más la fecha de
 * compra del producto. El `id` de la garantía no se duplica con un
 * alias: coincide con `claims.warranty_id` por la condición del
 * `INNER JOIN`, y el mapper lo usa como tal.
 */
const JOINED_CONTEXT = `
  warranties.product_id AS warranty_product_id,
  warranties.type AS warranty_type,
  warranties.provider AS warranty_provider,
  warranties.start_date AS warranty_start_date,
  warranties.duration_months AS warranty_duration_months,
  warranties.end_date AS warranty_end_date,
  warranties.policy_number AS warranty_policy_number,
  warranties.coverage AS warranty_coverage,
  warranties.contact_phone AS warranty_contact_phone,
  warranties.contact_email AS warranty_contact_email,
  warranties.is_archived AS warranty_is_archived,
  warranties.created_at AS warranty_created_at,
  warranties.updated_at AS warranty_updated_at,
  products.purchase_date AS product_purchase_date`;

const SELECT_BY_ID = `
SELECT claims.*,${JOINED_CONTEXT}
FROM claims
INNER JOIN warranties ON claims.warranty_id = warranties.id
INNER JOIN products ON warranties.product_id = products.id
WHERE claims.id = ?;
`;

const SELECT_ALL = `
SELECT claims.*,${JOINED_CONTEXT}
FROM claims
INNER JOIN warranties ON claims.warranty_id = warranties.id
INNER JOIN products ON warranties.product_id = products.id;
`;

const SELECT_BY_WARRANTY_ID = `
SELECT claims.*,${JOINED_CONTEXT}
FROM claims
INNER JOIN warranties ON claims.warranty_id = warranties.id
INNER JOIN products ON warranties.product_id = products.id
WHERE claims.warranty_id = ?;
`;

/**
 * Upsert por conflicto de `id`. La rama `DO UPDATE` renueva solamente el
 * estado y el cierre (`status`, `resolved_at`, `resolution`) más
 * `updated_at`: una fila existente conserva su `warranty_id`, su
 * `issue`, su `ticket_number` y su fecha de apertura (`opened_at`).
 */
const UPSERT_CLAIM = `
INSERT INTO claims (id, warranty_id, issue, status, ticket_number, opened_at, resolved_at, resolution, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  status = excluded.status,
  resolved_at = excluded.resolved_at,
  resolution = excluded.resolution,
  updated_at = excluded.updated_at;
`;

const DELETE_BY_ID = 'DELETE FROM claims WHERE id = ?;';

/**
 * Implementación SQLite de `ClaimRepository`.
 *
 * - Recibe la conexión `SQLiteDatabase` por constructor: no depende de
 *   React ni de ningún estado global, y puede probarse con dobles.
 * - Toda lectura une `warranties` y `products` mediante `INNER JOIN` y
 *   selecciona el contexto completo de la garantía: el mapper
 *   rehidrata con `openClaim` + `updateClaimStatus` sin consultas
 *   adicionales por fila.
 * - Todas las consultas con valores externos usan parámetros, nunca
 *   interpolación.
 * - `findByWarrantyId` se apoya en el índice `claims_warranty_id_idx`.
 * - Los errores de SQLite (por ejemplo, la clave foránea con
 *   `ON DELETE RESTRICT` al referenciar una garantía inexistente) y de
 *   las factorías del mapper llegan al llamador sin envolver.
 */
export class SQLiteClaimRepository implements ClaimRepository {
  private readonly db: SQLiteDatabase;

  constructor(db: SQLiteDatabase) {
    this.db = db;
  }

  async findById(id: string): Promise<Claim | null> {
    const row = await this.db.getFirstAsync<ClaimQueryRow>(SELECT_BY_ID, [
      id,
    ]);
    return row === null ? null : toClaim(row);
  }

  async findAll(): Promise<readonly Claim[]> {
    const rows = await this.db.getAllAsync<ClaimQueryRow>(SELECT_ALL);
    return rows.map(toClaim);
  }

  async findByWarrantyId(warrantyId: string): Promise<readonly Claim[]> {
    const rows = await this.db.getAllAsync<ClaimQueryRow>(
      SELECT_BY_WARRANTY_ID,
      [warrantyId],
    );
    return rows.map(toClaim);
  }

  async save(claim: Claim): Promise<void> {
    const row = toClaimRow(claim);
    await this.db.runAsync(UPSERT_CLAIM, [
      row.id,
      row.warranty_id,
      row.issue,
      row.status,
      row.ticket_number,
      row.opened_at,
      row.resolved_at,
      row.resolution,
      row.updated_at,
    ]);
  }

  async delete(id: string): Promise<void> {
    await this.db.runAsync(DELETE_BY_ID, [id]);
  }
}
