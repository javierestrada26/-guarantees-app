import type { SQLiteDatabase } from 'expo-sqlite';
import type { Category } from '../../domain/entities/category.entity';
import type { CategoryRepository } from '../../domain/repositories/category.repository';
import {
  toCategory,
  toCategoryRow,
  type CategoryRow,
} from '../mappers/category.mapper';

const SELECT_BY_ID = 'SELECT * FROM categories WHERE id = ?;';

const SELECT_ALL = 'SELECT * FROM categories;';

/**
 * Upsert por conflicto de `id`. La rama `DO UPDATE` renueva los campos
 * modificables pero no incluye `created_at`: una fila existente conserva
 * su fecha de creación original.
 */
const UPSERT_CATEGORY = `
INSERT INTO categories (id, name, icon, color, default_warranty_months, is_system, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  name = excluded.name,
  icon = excluded.icon,
  color = excluded.color,
  default_warranty_months = excluded.default_warranty_months,
  is_system = excluded.is_system;
`;

const DELETE_BY_ID = 'DELETE FROM categories WHERE id = ?;';

/**
 * Implementación SQLite de `CategoryRepository`.
 *
 * - Recibe la conexión `SQLiteDatabase` por constructor: no depende de
 *   React ni de ningún estado global, y puede probarse con dobles.
 * - Todas las consultas con valores externos usan parámetros, nunca
 *   interpolación.
 * - Los errores de SQLite y de las factorías del mapper llegan al
 *   llamador sin envolver (por ejemplo, el trigger que protege las
 *   categorías del sistema al intentar actualizar una semilla).
 */
export class SQLiteCategoryRepository implements CategoryRepository {
  private readonly db: SQLiteDatabase;

  constructor(db: SQLiteDatabase) {
    this.db = db;
  }

  async findById(id: string): Promise<Category | null> {
    const row = await this.db.getFirstAsync<CategoryRow>(SELECT_BY_ID, [id]);
    return row === null ? null : toCategory(row);
  }

  async findAll(): Promise<readonly Category[]> {
    const rows = await this.db.getAllAsync<CategoryRow>(SELECT_ALL);
    return rows.map(toCategory);
  }

  async save(category: Category): Promise<void> {
    const row = toCategoryRow(category);
    await this.db.runAsync(UPSERT_CATEGORY, [
      row.id,
      row.name,
      row.icon,
      row.color,
      row.default_warranty_months,
      row.is_system,
      row.created_at,
    ]);
  }

  async delete(id: string): Promise<void> {
    await this.db.runAsync(DELETE_BY_ID, [id]);
  }
}
