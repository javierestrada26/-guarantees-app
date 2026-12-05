import type { SQLiteDatabase } from 'expo-sqlite';
import type { Store } from '../../domain/entities/store.entity';
import type { StoreRepository } from '../../domain/repositories/store.repository';
import {
  toStore,
  toStoreRow,
  type StoreRow,
} from '../mappers/store.mapper';

const SELECT_BY_ID = 'SELECT * FROM stores WHERE id = ?;';

const SELECT_ALL = 'SELECT * FROM stores;';

/**
 * Upsert por conflicto de `id`. La rama `DO UPDATE` renueva los campos
 * modificables (`name`, `website`, `phone`, `email`, `address`) pero no
 * incluye `created_at`: una fila existente conserva su fecha de creación
 * original.
 */
const UPSERT_STORE = `
INSERT INTO stores (id, name, website, phone, email, address, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  name = excluded.name,
  website = excluded.website,
  phone = excluded.phone,
  email = excluded.email,
  address = excluded.address;
`;

const DELETE_BY_ID = 'DELETE FROM stores WHERE id = ?;';

/**
 * Implementación SQLite de `StoreRepository`.
 *
 * - Recibe la conexión `SQLiteDatabase` por constructor: no depende de
 *   React ni de ningún estado global, y puede probarse con dobles.
 * - Todas las consultas con valores externos usan parámetros, nunca
 *   interpolación.
 * - Los errores de SQLite y de las factorías del mapper llegan al
 *   llamador sin envolver.
 */
export class SQLiteStoreRepository implements StoreRepository {
  private readonly db: SQLiteDatabase;

  constructor(db: SQLiteDatabase) {
    this.db = db;
  }

  async findById(id: string): Promise<Store | null> {
    const row = await this.db.getFirstAsync<StoreRow>(SELECT_BY_ID, [id]);
    return row === null ? null : toStore(row);
  }

  async findAll(): Promise<readonly Store[]> {
    const rows = await this.db.getAllAsync<StoreRow>(SELECT_ALL);
    return rows.map(toStore);
  }

  async save(store: Store): Promise<void> {
    const row = toStoreRow(store);
    await this.db.runAsync(UPSERT_STORE, [
      row.id,
      row.name,
      row.website,
      row.phone,
      row.email,
      row.address,
      row.created_at,
    ]);
  }

  async delete(id: string): Promise<void> {
    await this.db.runAsync(DELETE_BY_ID, [id]);
  }
}
