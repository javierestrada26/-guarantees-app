import type { SQLiteDatabase } from 'expo-sqlite';
import type { Warranty } from '../../domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../domain/repositories/warranty.repository';
import {
  toWarranty,
  toWarrantyRow,
  type WarrantyQueryRow,
} from '../mappers/warranty.mapper';

const SELECT_BY_ID = `
SELECT warranties.*, products.purchase_date AS product_purchase_date
FROM warranties
INNER JOIN products ON warranties.product_id = products.id
WHERE warranties.id = ?;
`;

const SELECT_ALL = `
SELECT warranties.*, products.purchase_date AS product_purchase_date
FROM warranties
INNER JOIN products ON warranties.product_id = products.id;
`;

const SELECT_BY_PRODUCT_ID = `
SELECT warranties.*, products.purchase_date AS product_purchase_date
FROM warranties
INNER JOIN products ON warranties.product_id = products.id
WHERE warranties.product_id = ?;
`;

/**
 * Upsert por conflicto de `id`. La rama `DO UPDATE` renueva solamente
 * los campos modificables del dominio (más `end_date`, derivada) y
 * `updated_at`: una fila existente conserva su `product_id` original y
 * su fecha de creación (`created_at`).
 */
const UPSERT_WARRANTY = `
INSERT INTO warranties (id, product_id, type, provider, start_date, duration_months, end_date, policy_number, coverage, contact_phone, contact_email, is_archived, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  type = excluded.type,
  provider = excluded.provider,
  start_date = excluded.start_date,
  duration_months = excluded.duration_months,
  end_date = excluded.end_date,
  policy_number = excluded.policy_number,
  coverage = excluded.coverage,
  contact_phone = excluded.contact_phone,
  contact_email = excluded.contact_email,
  is_archived = excluded.is_archived,
  updated_at = excluded.updated_at;
`;

const DELETE_BY_ID = 'DELETE FROM warranties WHERE id = ?;';

/**
 * Implementación SQLite de `WarrantyRepository`.
 *
 * - Recibe la conexión `SQLiteDatabase` por constructor: no depende de
 *   React ni de ningún estado global, y puede probarse con dobles.
 * - Toda lectura une `products` mediante `INNER JOIN` y selecciona su
 *   fecha de compra: el mapper rehidrata con `createWarranty` sin
 *   consultas adicionales por fila.
 * - Todas las consultas con valores externos usan parámetros, nunca
 *   interpolación.
 * - `findByProductId` se apoya en el índice
 *   `warranties_product_id_idx`.
 * - Los errores de SQLite (por ejemplo, la clave foránea con
 *   `ON DELETE RESTRICT` al referenciar un producto inexistente) y de
 *   `createWarranty` llegan al llamador sin envolver.
 */
export class SQLiteWarrantyRepository implements WarrantyRepository {
  private readonly db: SQLiteDatabase;

  constructor(db: SQLiteDatabase) {
    this.db = db;
  }

  async findById(id: string): Promise<Warranty | null> {
    const row = await this.db.getFirstAsync<WarrantyQueryRow>(SELECT_BY_ID, [
      id,
    ]);
    return row === null ? null : toWarranty(row);
  }

  async findAll(): Promise<readonly Warranty[]> {
    const rows = await this.db.getAllAsync<WarrantyQueryRow>(SELECT_ALL);
    return rows.map(toWarranty);
  }

  async findByProductId(productId: string): Promise<readonly Warranty[]> {
    const rows = await this.db.getAllAsync<WarrantyQueryRow>(
      SELECT_BY_PRODUCT_ID,
      [productId],
    );
    return rows.map(toWarranty);
  }

  async save(warranty: Warranty): Promise<void> {
    const row = toWarrantyRow(warranty);
    await this.db.runAsync(UPSERT_WARRANTY, [
      row.id,
      row.product_id,
      row.type,
      row.provider,
      row.start_date,
      row.duration_months,
      row.end_date,
      row.policy_number,
      row.coverage,
      row.contact_phone,
      row.contact_email,
      row.is_archived,
      row.created_at,
      row.updated_at,
    ]);
  }

  async delete(id: string): Promise<void> {
    await this.db.runAsync(DELETE_BY_ID, [id]);
  }
}
