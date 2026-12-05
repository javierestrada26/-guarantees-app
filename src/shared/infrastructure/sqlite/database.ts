import * as SQLite from 'expo-sqlite';
import { runMigrations } from './migrations';

/** Nombre del archivo de la base de datos SQLite. */
export const DATABASE_NAME = 'mis-garantias.db';

/**
 * Abre la base de datos del catálogo y la devuelve lista para usar.
 *
 * - Activa `PRAGMA foreign_keys = ON` en cada conexión (SQLite lo
 *   desactiva por defecto y el ajuste no persiste entre conexiones).
 * - Aplica las migraciones pendientes antes de devolver la conexión,
 *   de modo que ningún llamador vea un esquema a medio migrar.
 *
 * No mantiene ninguna conexión singleton ni ninguna `Promise` memorizada:
 * el ciclo de vida de la conexión devuelta pertenece al llamador y será
 * gestionado por la composición de la aplicación en una spec futura.
 */
export async function openDatabase(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
  await db.runAsync('PRAGMA foreign_keys = ON');
  await runMigrations(db);
  return db;
}
