import * as SQLite from 'expo-sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import {
  DATABASE_NAME,
  openDatabase,
} from '../../../../src/shared/infrastructure/sqlite/database';
import {
  runMigrations,
} from '../../../../src/shared/infrastructure/sqlite/migrations';

// La apertura real de expo-sqlite nunca se ejecuta en Jest: se sustituye
// por un doble y las migraciones se aíslan con su propio módulo simulado.
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(),
}));

jest.mock(
  '../../../../src/shared/infrastructure/sqlite/migrations',
  () => ({
    runMigrations: jest.fn(),
  }),
);

const openDatabaseAsyncMock = SQLite.openDatabaseAsync as unknown as jest.Mock;
const runMigrationsMock = runMigrations as unknown as jest.Mock;

/**
 * Doble de conexión: solo implementa `runAsync`, que es lo que usa
 * `openDatabase` para activar el `PRAGMA foreign_keys`.
 */
function createConnectionDouble(): {
  db: SQLiteDatabase;
  runAsync: ReturnType<typeof jest.fn>;
} {
  const runAsync = jest.fn().mockResolvedValue(undefined);
  const db = { runAsync } as unknown as SQLiteDatabase;
  return { db, runAsync };
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe('DATABASE_NAME', () => {
  test("es 'mis-garantias.db'", () => {
    expect(DATABASE_NAME).toBe('mis-garantias.db');
  });
});

describe('openDatabase', () => {
  test("abre 'mis-garantias.db' con openDatabaseAsync", async () => {
    const { db } = createConnectionDouble();
    openDatabaseAsyncMock.mockResolvedValue(db);

    await openDatabase();

    expect(openDatabaseAsyncMock).toHaveBeenCalledTimes(1);
    expect(openDatabaseAsyncMock).toHaveBeenCalledWith('mis-garantias.db');
  });

  test('activa PRAGMA foreign_keys = ON en la conexión', async () => {
    const { db, runAsync } = createConnectionDouble();
    openDatabaseAsyncMock.mockResolvedValue(db);

    await openDatabase();

    expect(runAsync).toHaveBeenCalledWith('PRAGMA foreign_keys = ON');
  });

  test('ejecuta las migraciones antes de devolver la conexión', async () => {
    const { db, runAsync } = createConnectionDouble();
    openDatabaseAsyncMock.mockResolvedValue(db);

    const result = await openDatabase();

    expect(runMigrationsMock).toHaveBeenCalledTimes(1);
    expect(runMigrationsMock).toHaveBeenCalledWith(db);
    expect(runAsync.mock.invocationCallOrder[0]).toBeLessThan(
      runMigrationsMock.mock.invocationCallOrder[0],
    );
    expect(result).toBe(db);
  });

  test('no memoriza la conexión: dos llamadas abren dos bases', async () => {
    const first = createConnectionDouble();
    const second = createConnectionDouble();
    openDatabaseAsyncMock
      .mockResolvedValueOnce(first.db)
      .mockResolvedValueOnce(second.db);

    const firstResult = await openDatabase();
    const secondResult = await openDatabase();

    expect(firstResult).toBe(first.db);
    expect(secondResult).toBe(second.db);
    expect(openDatabaseAsyncMock).toHaveBeenCalledTimes(2);
    expect(runMigrationsMock).toHaveBeenNthCalledWith(1, first.db);
    expect(runMigrationsMock).toHaveBeenNthCalledWith(2, second.db);
  });

  test('no memoriza la Promise: llamadas concurrentes abren bases distintas', async () => {
    const first = createConnectionDouble();
    const second = createConnectionDouble();
    openDatabaseAsyncMock
      .mockResolvedValueOnce(first.db)
      .mockResolvedValueOnce(second.db);

    const [firstResult, secondResult] = await Promise.all([
      openDatabase(),
      openDatabase(),
    ]);

    expect(firstResult).toBe(first.db);
    expect(secondResult).toBe(second.db);
    expect(openDatabaseAsyncMock).toHaveBeenCalledTimes(2);
  });

  test('propaga el error de openDatabaseAsync sin envolver', async () => {
    const failure = new Error('fallo al abrir la base');
    openDatabaseAsyncMock.mockRejectedValue(failure);

    await expect(openDatabase()).rejects.toBe(failure);
    expect(runMigrationsMock).not.toHaveBeenCalled();
  });

  test('propaga el error de las migraciones sin envolver', async () => {
    const { db } = createConnectionDouble();
    openDatabaseAsyncMock.mockResolvedValue(db);
    const failure = new Error('fallo de migración');
    runMigrationsMock.mockRejectedValue(failure);

    await expect(openDatabase()).rejects.toBe(failure);
  });
});
