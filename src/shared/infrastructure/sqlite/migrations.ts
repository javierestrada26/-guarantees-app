import type { SQLiteDatabase } from 'expo-sqlite';
import {
  createCategory,
  SYSTEM_CATEGORY_SEEDS,
  type Category,
} from '../../../categories/domain/entities/category.entity';
import type { IsoDate } from '../../../shared/domain/value-objects/iso-date.vo';

/**
 * Versión actual del esquema de la base de datos.
 *
 * `PRAGMA user_version` guarda en el propio archivo la versión aplicada.
 * Una base con `user_version >= DATABASE_VERSION` ya está migrada y no
 * vuelve a ejecutar ninguna migración. Las specs futuras que añadan
 * tablas deben incrementar este número y encadenar su migración
 * incremental: cada versión publicada queda congelada con su
 * `PRAGMA user_version` explícito (la 1 y la 2 al cerrar sus specs, la
 * 3 y la 4 al cerrar las suyas).
 */
export const DATABASE_VERSION = 4;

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

const CREATE_WARRANTIES_TABLE = `
CREATE TABLE warranties (
  id TEXT PRIMARY KEY NOT NULL,
  product_id TEXT NOT NULL,
  type TEXT NOT NULL
    CHECK (type IN ('manufacturer', 'store', 'extended')),
  provider TEXT NOT NULL,
  start_date TEXT NOT NULL,
  duration_months INTEGER NOT NULL
    CHECK (duration_months BETWEEN 1 AND 240),
  end_date TEXT NOT NULL,
  policy_number TEXT,
  coverage TEXT,
  contact_phone TEXT,
  contact_email TEXT,
  is_archived INTEGER NOT NULL
    CHECK (is_archived IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,

  FOREIGN KEY (product_id) REFERENCES products(id)
    ON DELETE RESTRICT
);
`;

const CREATE_REMINDERS_TABLE = `
CREATE TABLE reminders (
  id TEXT PRIMARY KEY NOT NULL,
  warranty_id TEXT NOT NULL,
  offset_days INTEGER NOT NULL
    CHECK (offset_days > 0),
  fire_at TEXT NOT NULL,
  notification_id TEXT,
  status TEXT NOT NULL
    CHECK (status IN ('scheduled', 'sent', 'cancelled')),
  created_at TEXT NOT NULL,

  FOREIGN KEY (warranty_id) REFERENCES warranties(id)
    ON DELETE RESTRICT
);
`;

const CREATE_CLAIMS_TABLE = `
CREATE TABLE claims (
  id TEXT PRIMARY KEY NOT NULL,
  warranty_id TEXT NOT NULL,
  issue TEXT NOT NULL,
  status TEXT NOT NULL
    CHECK (status IN ('open', 'in_progress', 'resolved', 'rejected')),
  ticket_number TEXT,
  opened_at TEXT NOT NULL,
  resolved_at TEXT,
  resolution TEXT,
  updated_at TEXT NOT NULL,

  FOREIGN KEY (warranty_id) REFERENCES warranties(id)
    ON DELETE RESTRICT,

  CHECK (
    (status IN ('resolved', 'rejected') AND resolved_at IS NOT NULL)
    OR
    (status IN ('open', 'in_progress')
      AND resolved_at IS NULL
      AND resolution IS NULL)
  )
);
`;

const CREATE_WARRANTIES_PRODUCT_ID_INDEX = `
CREATE INDEX warranties_product_id_idx ON warranties(product_id);
`;

const CREATE_REMINDERS_WARRANTY_ID_INDEX = `
CREATE INDEX reminders_warranty_id_idx ON reminders(warranty_id);
`;

const CREATE_CLAIMS_WARRANTY_ID_INDEX = `
CREATE INDEX claims_warranty_id_idx ON claims(warranty_id);
`;

const CREATE_ATTACHMENTS_TABLE = `
CREATE TABLE attachments (
  id TEXT PRIMARY KEY NOT NULL,
  owner_type TEXT NOT NULL
    CHECK (owner_type IN ('product', 'warranty', 'claim')),
  owner_id TEXT NOT NULL
    CHECK (length(trim(owner_id)) > 0),
  kind TEXT NOT NULL
    CHECK (kind IN (
      'receipt', 'invoice', 'warranty_card',
      'manual', 'photo', 'other'
    )),
  file_uri TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL
    CHECK (
      mime_type = 'application/pdf'
      OR mime_type GLOB 'image/?*'
    ),
  size_bytes INTEGER NOT NULL
    CHECK (size_bytes BETWEEN 1 AND 10485760),
  created_at TEXT NOT NULL
);
`;

const CREATE_SETTINGS_TABLE = `
CREATE TABLE settings (
  id INTEGER PRIMARY KEY NOT NULL
    CHECK (id = 1),
  currency TEXT NOT NULL
    CHECK (currency IN ('MXN', 'USD', 'EUR', 'COP', 'ARS', 'CLP', 'PEN')),
  locale TEXT NOT NULL,
  reminder_offsets_days TEXT NOT NULL
    CHECK (
      json_valid(reminder_offsets_days)
      AND json_type(reminder_offsets_days) = 'array'
    ),
  notifications_enabled INTEGER NOT NULL
    CHECK (notifications_enabled IN (0, 1)),
  theme TEXT NOT NULL
    CHECK (theme IN ('system', 'light', 'dark')),
  expiring_threshold_days INTEGER NOT NULL
    CHECK (expiring_threshold_days >= 0)
);
`;

const CREATE_ATTACHMENTS_OWNER_INDEX = `
CREATE INDEX attachments_owner_type_owner_id_idx
ON attachments(owner_type, owner_id);
`;

/**
 * Migración V4 (SPEC 12): retira los triggers de protección al inicio,
 * renombra y siembra las categorías del sistema, recrea los triggers y
 * añade la columna de ajustes, sin desactivarlos permanentemente.
 */

const DROP_CATEGORIES_SYSTEM_UPDATE_GUARD = `
DROP TRIGGER IF EXISTS categories_system_update_guard;
`;

const DROP_CATEGORIES_SYSTEM_DELETE_GUARD = `
DROP TRIGGER IF EXISTS categories_system_delete_guard;
`;

/**
 * Renombrado de una categoría del sistema: solo cambia `name`. El id,
 * el icono, el color y la garantía por defecto se conservan, de modo que
 * los productos existentes mantienen su `category_id`.
 */
const RENAME_SYSTEM_CATEGORY = `
UPDATE categories
SET name = ?
WHERE id = ?;
`;

/**
 * Renombrados de V4 (SPEC 12). Los ids no cambian: `ON DELETE RESTRICT`
 * y los datos existentes hacen que actualizar claves foráneas sea un
 * riesgo innecesario.
 */
const V4_SYSTEM_CATEGORY_RENAMES: readonly {
  readonly id: string;
  readonly newName: string;
}[] = [
  { id: 'category-system-electronica', newName: 'Tecnología' },
  { id: 'category-system-vehiculos', newName: 'Herramientas' },
];

/**
 * Fecha de creación de las semillas añadidas en V4. Coincide con la de
 * las semillas de V1 (`SYSTEM_CATEGORY_SEED_DATE`): son datos inmutables
 * que se siembran una sola vez y no necesitan un `Clock`.
 */
const V4_SYSTEM_CATEGORY_SEED_DATE: IsoDate = '2026-01-01';

/**
 * Semillas de categorías del sistema añadidas en V4 (SPEC 12): Deportes
 * y Otros del prototipo. Se construyen con `createCategory` para que las
 * invariantes se verifiquen en la carga del módulo.
 */
const V4_SYSTEM_CATEGORY_SEEDS: readonly Category[] = [
  createCategory({
    id: 'category-system-deportes',
    name: 'Deportes',
    icon: 'figure.outdoor.cycle',
    color: '#FF2D55',
    defaultWarrantyMonths: 12,
    isSystem: true,
    createdAt: V4_SYSTEM_CATEGORY_SEED_DATE,
  }),
  createCategory({
    id: 'category-system-otros',
    name: 'Otros',
    icon: 'shippingbox',
    color: '#AF52DE',
    defaultWarrantyMonths: 12,
    isSystem: true,
    createdAt: V4_SYSTEM_CATEGORY_SEED_DATE,
  }),
];

/**
 * Añade `settings.default_warranty_months` con `DEFAULT 12`: las filas
 * existentes conservan todos sus valores y solo reciben la columna
 * nueva con un valor válido para el CHECK.
 */
const ALTER_SETTINGS_ADD_DEFAULT_WARRANTY_MONTHS = `
ALTER TABLE settings
ADD COLUMN default_warranty_months INTEGER NOT NULL
  DEFAULT 12
  CHECK (default_warranty_months BETWEEN 1 AND 240);
`;

/**
 * Migración inicial (versión 1): tablas `categories`, `stores` y
 * `products`, índices por categoría y tienda, triggers de protección de
 * las categorías del sistema, semillas idempotentes y actualización de
 * `PRAGMA user_version`, todo dentro de una transacción.
 *
 * CONGELADA: la versión ya está publicada y no se reescribe. El literal
 * `'PRAGMA user_version = 1'` es deliberado — no interpola
 * `DATABASE_VERSION` — para que futuras versiones no arrastraen a V1.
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

    await db.runAsync('PRAGMA user_version = 1');
  });
}

/**
 * Migración V2: tablas `warranties`, `reminders` y `claims`, índices por
 * garantía y producto, y actualización a `PRAGMA user_version = 2`, todo
 * dentro de una transacción propia (atómica y reintegrable por separado
 * respecto a V1).
 *
 * - `warranties.end_date` y `reminders.fire_at` son columnas derivadas:
 *   se persisten para consulta, pero la fuente de verdad sigue siendo
 *   la factoría del dominio, que las recalcula al rehidratar.
 * - `WarrantyStatus` NO se persiste: se calcula con `getWarrantyStatus`
 *   en cada uso.
 * - Los checks replican las invariantes del dominio para proteger la
 *   base frente a escrituras fuera de los repositorios.
 * - Las claves foráneas son restrictivas: la orquestación de borrados
 *   pertenece a la capa de aplicación.
 */
async function migrateToV2(db: SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync(CREATE_WARRANTIES_TABLE);
    await db.runAsync(CREATE_REMINDERS_TABLE);
    await db.runAsync(CREATE_CLAIMS_TABLE);
    await db.runAsync(CREATE_WARRANTIES_PRODUCT_ID_INDEX);
    await db.runAsync(CREATE_REMINDERS_WARRANTY_ID_INDEX);
    await db.runAsync(CREATE_CLAIMS_WARRANTY_ID_INDEX);

    await db.runAsync('PRAGMA user_version = 2');
  });
}

/**
 * Migración V3: tablas `attachments` y `settings`, índice compuesto por
 * dueño y actualización a `PRAGMA user_version = 3`, todo dentro de una
 * transacción propia.
 *
 * - La asociación polimórfica de adjuntos no declara claves foráneas ni
 *   triggers porque puede apuntar a productos, garantías o reclamaciones.
 * - `settings` solamente admite la fila singleton `id = 1`; la migración
 *   no inserta configuración inicial.
 * - Los checks replican las invariantes estructurales del dominio. La
 *   validación de los elementos de `reminder_offsets_days` pertenece a
 *   la factoría de `Settings`.
 */
async function migrateToV3(db: SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync(CREATE_ATTACHMENTS_TABLE);
    await db.runAsync(CREATE_SETTINGS_TABLE);
    await db.runAsync(CREATE_ATTACHMENTS_OWNER_INDEX);

    await db.runAsync('PRAGMA user_version = 3');
  });
}

/**
 * Migración V4 (SPEC 12): renombrado de las categorías del sistema
 * (Electrónica → Tecnología, Vehículos → Herramientas), semillas nuevas
 * (Deportes, Otros) y columna `settings.default_warranty_months`, todo
 * dentro de una transacción propia.
 *
 * - Los triggers que protegen las categorías del sistema impiden el
 *   renombrado, así que se retiran al inicio y se recrean antes de
 *   terminar: nunca quedan desactivados permanentemente.
 * - Los renombrados solo cambian `name`; los ids se conservan y los
 *   productos existentes mantienen su `category_id`.
 * - El `ALTER TABLE` añade la columna de ajustes con `DEFAULT 12` sin
 *   sobrescribir los ajustes existentes.
 */
async function migrateToV4(db: SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync(DROP_CATEGORIES_SYSTEM_UPDATE_GUARD);
    await db.runAsync(DROP_CATEGORIES_SYSTEM_DELETE_GUARD);

    for (const rename of V4_SYSTEM_CATEGORY_RENAMES) {
      await db.runAsync(RENAME_SYSTEM_CATEGORY, [
        rename.newName,
        rename.id,
      ]);
    }

    for (const seed of V4_SYSTEM_CATEGORY_SEEDS) {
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

    await db.runAsync(CREATE_CATEGORIES_SYSTEM_UPDATE_GUARD);
    await db.runAsync(CREATE_CATEGORIES_SYSTEM_DELETE_GUARD);

    await db.runAsync(ALTER_SETTINGS_ADD_DEFAULT_WARRANTY_MONTHS);

    await db.runAsync('PRAGMA user_version = 4');
  });
}

/**
 * Aplica las migraciones pendientes sobre una conexión abierta.
 *
 * - Lee la versión actual con `PRAGMA user_version`.
 * - Una base con versión `>= DATABASE_VERSION` no ejecuta nada.
 * - Cada versión se aplica con `withTransactionAsync`: si algo falla,
 *   la versión no se guarda y la migración se reintenta en la próxima
 *   apertura desde el último `user_version` comprometido.
 * - Una base con `user_version = 0` ejecuta V1, V2, V3 y V4; una base
 *   con `user_version = 1` ejecuta V2, V3 y V4; una base con
 *   `user_version = 2` ejecuta V3 y V4; una base con
 *   `user_version = 3` ejecuta solamente V4.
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

  if (currentVersion < 2) {
    await migrateToV2(db);
  }

  if (currentVersion < 3) {
    await migrateToV3(db);
  }

  if (currentVersion < 4) {
    await migrateToV4(db);
  }
}
