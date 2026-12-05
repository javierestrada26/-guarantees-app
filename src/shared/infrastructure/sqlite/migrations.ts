import type { SQLiteDatabase } from 'expo-sqlite';
import { SYSTEM_CATEGORY_SEEDS } from '../../../categories/domain/entities/category.entity';

/**
 * Versión actual del esquema de la base de datos.
 *
 * `PRAGMA user_version` guarda en el propio archivo la versión aplicada.
 * Una base con `user_version >= DATABASE_VERSION` ya está migrada y no
 * vuelve a ejecutar ninguna migración. Las specs futuras que añadan
 * tablas deben incrementar este número y encadenar su migración
 * incremental: la versión 1 queda congelada al terminar esta entrega.
 */
export const DATABASE_VERSION = 1;

const CREATE_CATEGORIES_TABLE = `
CREATE TABLE categories (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  default_warranty_months INTEGER NOT NULL
    CHECK (default_warranty_months BETWEEN 1 AND 240),
  is_system INTEGER NOT NULL
    CHECK (is_system IN (0, 1)),
  created_at TEXT NOT NULL
);
`;

const CREATE_STORES_TABLE = `
CREATE TABLE stores (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  website TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  created_at TEXT NOT NULL
);
`;

const CREATE_PRODUCTS_TABLE = `
CREATE TABLE products (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  brand TEXT,
  model TEXT,
  serial_number TEXT,
  category_id TEXT NOT NULL,
  store_id TEXT,
  purchase_date TEXT NOT NULL,
  purchase_price_amount_cents INTEGER
    CHECK (purchase_price_amount_cents >= 0),
  purchase_price_currency TEXT,
  image_uri TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,

  FOREIGN KEY (category_id) REFERENCES categories(id)
    ON DELETE RESTRICT,

  FOREIGN KEY (store_id) REFERENCES stores(id)
    ON DELETE RESTRICT,

  CHECK (
    (
      purchase_price_amount_cents IS NULL
      AND purchase_price_currency IS NULL
    )
    OR
    (
      purchase_price_amount_cents IS NOT NULL
      AND purchase_price_currency IS NOT NULL
    )
  )
);
`;

const CREATE_PRODUCTS_CATEGORY_ID_INDEX = `
CREATE INDEX products_category_id_idx ON products(category_id);
`;

const CREATE_PRODUCTS_STORE_ID_INDEX = `
CREATE INDEX products_store_id_idx ON products(store_id);
`;

/**
 * Impide modificar cualquier fila de categoría del sistema (`is_system = 1`).
 * SQLite aborta la operación con el error original del trigger.
 */
const CREATE_CATEGORIES_SYSTEM_UPDATE_GUARD = `
CREATE TRIGGER categories_system_update_guard
BEFORE UPDATE ON categories
FOR EACH ROW
WHEN OLD.is_system = 1
BEGIN
  SELECT RAISE(ABORT, 'No se pueden modificar las categorías del sistema.');
END;
`;

/**
 * Impide borrar cualquier fila de categoría del sistema (`is_system = 1`).
 * SQLite aborta la operación con el error original del trigger.
 */
const CREATE_CATEGORIES_SYSTEM_DELETE_GUARD = `
CREATE TRIGGER categories_system_delete_guard
BEFORE DELETE ON categories
FOR EACH ROW
WHEN OLD.is_system = 1
BEGIN
  SELECT RAISE(ABORT, 'No se pueden borrar las categorías del sistema.');
END;
`;

/**
 * Inserción idempotente de las semillas: `INSERT OR IGNORE` salta las
 * filas cuyo `id` ya existe. Los valores no se duplican aquí; provienen
 * de `SYSTEM_CATEGORY_SEEDS` mediante parámetros.
 */
const INSERT_SYSTEM_CATEGORY = `
INSERT OR IGNORE INTO categories (id, name, icon, color, default_warranty_months, is_system, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?);
`;

/**
 * Migración inicial (versión 1): tablas `categories`, `stores` y
 * `products`, índices por categoría y tienda, triggers de protección de
 * las categorías del sistema, semillas idempotentes y actualización de
 * `PRAGMA user_version`, todo dentro de una transacción.
 */
async function migrateToV1(db: SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync(CREATE_CATEGORIES_TABLE);
    await db.runAsync(CREATE_STORES_TABLE);
    await db.runAsync(CREATE_PRODUCTS_TABLE);
    await db.runAsync(CREATE_PRODUCTS_CATEGORY_ID_INDEX);
    await db.runAsync(CREATE_PRODUCTS_STORE_ID_INDEX);
    await db.runAsync(CREATE_CATEGORIES_SYSTEM_UPDATE_GUARD);
    await db.runAsync(CREATE_CATEGORIES_SYSTEM_DELETE_GUARD);

    for (const seed of SYSTEM_CATEGORY_SEEDS) {
      await db.runAsync(INSERT_SYSTEM_CATEGORY, [
        seed.id,
        seed.name,
        seed.icon,
        seed.color,
        seed.defaultWarrantyMonths,
        seed.isSystem ? 1 : 0,
        seed.createdAt,
      ]);
    }

    await db.runAsync(`PRAGMA user_version = ${DATABASE_VERSION}`);
  });
}

/**
 * Aplica las migraciones pendientes sobre una conexión abierta.
 *
 * - Lee la versión actual con `PRAGMA user_version`.
 * - Una base con versión `>= DATABASE_VERSION` no ejecuta nada.
 * - Cada versión se aplica con `withTransactionAsync`: si algo falla,
 *   la versión no se guarda y la migración se reintenta en la próxima
 *   apertura.
 */
export async function runMigrations(db: SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = row?.user_version ?? 0;

  if (currentVersion >= DATABASE_VERSION) {
    return;
  }

  if (currentVersion < 1) {
    await migrateToV1(db);
  }
}
