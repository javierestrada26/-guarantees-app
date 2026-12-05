import type { SQLiteDatabase } from 'expo-sqlite';
import type { Product } from '../../domain/entities/product.entity';
import type { ProductRepository } from '../../domain/repositories/product.repository';
import {
  toProduct,
  toProductRow,
  type ProductRow,
} from '../mappers/product.mapper';

const SELECT_BY_ID = 'SELECT * FROM products WHERE id = ?;';

const SELECT_ALL = 'SELECT * FROM products;';

const SELECT_BY_CATEGORY_ID = 'SELECT * FROM products WHERE category_id = ?;';

const SELECT_BY_STORE_ID = 'SELECT * FROM products WHERE store_id = ?;';

/**
 * Upsert por conflicto de `id`. La rama `DO UPDATE` renueva los campos
 * modificables (incluido `updated_at`) pero no incluye `created_at`:
 * una fila existente conserva su fecha de creación original.
 */
const UPSERT_PRODUCT = `
INSERT INTO products (id, name, brand, model, serial_number, category_id, store_id, purchase_date, purchase_price_amount_cents, purchase_price_currency, image_uri, notes, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  name = excluded.name,
  brand = excluded.brand,
  model = excluded.model,
  serial_number = excluded.serial_number,
  category_id = excluded.category_id,
  store_id = excluded.store_id,
  purchase_date = excluded.purchase_date,
  purchase_price_amount_cents = excluded.purchase_price_amount_cents,
  purchase_price_currency = excluded.purchase_price_currency,
  image_uri = excluded.image_uri,
  notes = excluded.notes,
  updated_at = excluded.updated_at;
`;

const DELETE_BY_ID = 'DELETE FROM products WHERE id = ?;';

/**
 * Implementación SQLite de `ProductRepository`.
 *
 * - Recibe la conexión `SQLiteDatabase` por constructor: no depende de
 *   React ni de ningún estado global, y puede probarse con dobles.
 * - Todas las consultas con valores externos usan parámetros, nunca
 *   interpolación.
 * - Las consultas por categoría y tienda se apoyan en los índices
 *   `products_category_id_idx` y `products_store_id_idx`.
 * - Los errores de SQLite (por ejemplo, las claves foráneas con
 *   `ON DELETE RESTRICT` al referenciar una fila inexistente) y de las
 *   factorías del mapper llegan al llamador sin envolver.
 */
export class SQLiteProductRepository implements ProductRepository {
  private readonly db: SQLiteDatabase;

  constructor(db: SQLiteDatabase) {
    this.db = db;
  }

  async findById(id: string): Promise<Product | null> {
    const row = await this.db.getFirstAsync<ProductRow>(SELECT_BY_ID, [id]);
    return row === null ? null : toProduct(row);
  }

  async findAll(): Promise<readonly Product[]> {
    const rows = await this.db.getAllAsync<ProductRow>(SELECT_ALL);
    return rows.map(toProduct);
  }

  async findByCategoryId(categoryId: string): Promise<readonly Product[]> {
    const rows = await this.db.getAllAsync<ProductRow>(SELECT_BY_CATEGORY_ID, [
      categoryId,
    ]);
    return rows.map(toProduct);
  }

  async findByStoreId(storeId: string): Promise<readonly Product[]> {
    const rows = await this.db.getAllAsync<ProductRow>(SELECT_BY_STORE_ID, [
      storeId,
    ]);
    return rows.map(toProduct);
  }

  async save(product: Product): Promise<void> {
    const row = toProductRow(product);
    await this.db.runAsync(UPSERT_PRODUCT, [
      row.id,
      row.name,
      row.brand,
      row.model,
      row.serial_number,
      row.category_id,
      row.store_id,
      row.purchase_date,
      row.purchase_price_amount_cents,
      row.purchase_price_currency,
      row.image_uri,
      row.notes,
      row.created_at,
      row.updated_at,
    ]);
  }

  async delete(id: string): Promise<void> {
    await this.db.runAsync(DELETE_BY_ID, [id]);
  }
}
