import type { SQLiteDatabase } from 'expo-sqlite';
import { SQLiteTransactionManager } from '../../../../src/shared/infrastructure/sqlite/sqlite-transaction-manager';
import type { TransactionManager } from '../../../../src/shared/application/ports/transaction-manager';

/**
 * Doble de `SQLiteDatabase`: replica la parte observable del contrato
 * real de `withTransactionAsync` (BEGIN → tarea → COMMIT; ROLLBACK y
 * error original si la tarea falla). El rollback lo decide SQLite; el
 * doble solo refleja la ejecución y la propagación del error.
 */
function createDatabaseDouble(): {
  db: SQLiteDatabase;
  withTransactionAsync: jest.Mock;
} {
  const withTransactionAsync = jest.fn(async (task: () => Promise<void>) => {
    await task();
  });
  const db = { withTransactionAsync } as unknown as SQLiteDatabase;
  return { db, withTransactionAsync };
}

describe('SQLiteTransactionManager', () => {
  test('confirma la operación exitosa y devuelve su valor', async () => {
    const { db, withTransactionAsync } = createDatabaseDouble();
    const manager: TransactionManager = new SQLiteTransactionManager(db);

    const result = await manager.runInTransaction(async () => 42);

    expect(result).toBe(42);
    expect(withTransactionAsync).toHaveBeenCalledTimes(1);
    expect(typeof withTransactionAsync.mock.calls[0]?.[0]).toBe('function');
  });

  test('propaga objetos completos como valor de la operación', async () => {
    const { db } = createDatabaseDouble();
    const manager: TransactionManager = new SQLiteTransactionManager(db);
    const restored = { restoredPurchases: 8 };

    await expect(
      manager.runInTransaction(async () => restored),
    ).resolves.toBe(restored);
  });

  test('propaga el error de la operación sin envolverlo', async () => {
    const { db } = createDatabaseDouble();
    const manager: TransactionManager = new SQLiteTransactionManager(db);
    const failure = new Error('SQLITE_CONSTRAINT: fallo simulado');

    await expect(
      manager.runInTransaction(async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);
  });

  test('la primera transacción define la unidad: las anidadas no abren otra', async () => {
    const { db, withTransactionAsync } = createDatabaseDouble();
    const manager: TransactionManager = new SQLiteTransactionManager(db);

    const result = await manager.runInTransaction(async () => {
      const inner = await manager.runInTransaction(async () => 'interno');
      return `externo(${inner})`;
    });

    expect(result).toBe('externo(interno)');
    expect(withTransactionAsync).toHaveBeenCalledTimes(1);
  });

  test('un fallo en la anidada propaga al exterior y revierte la unidad completa', async () => {
    const { db, withTransactionAsync } = createDatabaseDouble();
    const manager: TransactionManager = new SQLiteTransactionManager(db);
    const failure = new Error('fallo en la operación anidada');

    await expect(
      manager.runInTransaction(async () => {
        await manager.runInTransaction(async () => {
          throw failure;
        });
      }),
    ).rejects.toBe(failure);

    // La profundidad se restablece aunque la unidad falle: el gestor
    // queda operativo y la siguiente llamada vuelve a envolver.
    expect(await manager.runInTransaction(async () => 'ok')).toBe('ok');
    expect(withTransactionAsync).toHaveBeenCalledTimes(2);
  });

  test('queda operativo tras un rollback: la siguiente transacción confirma de nuevo', async () => {
    const { db, withTransactionAsync } = createDatabaseDouble();
    const manager: TransactionManager = new SQLiteTransactionManager(db);

    await expect(
      manager.runInTransaction(async () => {
        throw new Error('fallo inicial');
      }),
    ).rejects.toThrow('fallo inicial');

    const result = await manager.runInTransaction(async () => 'reintento');

    expect(result).toBe('reintento');
    expect(withTransactionAsync).toHaveBeenCalledTimes(2);
  });

  test('transacciones consecutivas se envuelven una a una', async () => {
    const { db, withTransactionAsync } = createDatabaseDouble();
    const manager: TransactionManager = new SQLiteTransactionManager(db);

    expect(await manager.runInTransaction(async () => 'uno')).toBe('uno');
    expect(await manager.runInTransaction(async () => 'dos')).toBe('dos');

    expect(withTransactionAsync).toHaveBeenCalledTimes(2);
  });
});
