import {
  DemoDatabase,
  type DemoSnapshot,
} from '../../../../src/shared/infrastructure/demo/demo-database';
import { InMemoryTransactionManager } from '../../../../src/shared/infrastructure/demo/in-memory-transaction-manager';
import type { TransactionManager } from '../../../../src/shared/application/ports/transaction-manager';

interface Row {
  readonly id: string;
  readonly value: number;
}

function row(id: string, value: number): Row {
  return { id, value };
}

/** Escenario base: dos filas previas repartidas en dos colecciones. */
function seededDatabase(): DemoDatabase {
  const database = new DemoDatabase();
  database.collection<Row>('products').set('product-1', row('product-1', 1));
  database.collection<Row>('warranties').set('warranty-1', row('warranty-1', 10));
  return database;
}

describe('InMemoryTransactionManager', () => {
  test('confirma: las escrituras de la operación persisten al resolver', async () => {
    const database = seededDatabase();
    const manager: TransactionManager = new InMemoryTransactionManager(database);

    await manager.runInTransaction(async () => {
      database.collection<Row>('products').set('product-2', row('product-2', 2));
    });

    expect(database.collection<Row>('products').get('product-2')).toEqual(row('product-2', 2));
    expect(database.collection<Row>('products').get('product-1')).toEqual(row('product-1', 1));
  });

  test('revierte todas las colecciones cuando la operación falla y propaga el error sin envolver', async () => {
    const database = seededDatabase();
    const manager = new InMemoryTransactionManager(database);
    const failure = new Error('fallo simulado dentro de la transacción');

    await expect(
      manager.runInTransaction(async () => {
        database.collection<Row>('products').set('product-2', row('product-2', 2));
        database.collection<Row>('warranties').set('warranty-2', row('warranty-2', 20));
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(database.collection<Row>('products').has('product-2')).toBe(false);
    expect(database.collection<Row>('warranties').has('warranty-2')).toBe(false);
    expect(database.collection<Row>('products').get('product-1')).toEqual(row('product-1', 1));
    expect(database.collection<Row>('warranties').get('warranty-1')).toEqual(row('warranty-1', 10));
  });

  test('revierte la fila de ajustes modificada dentro de la operación fallida', async () => {
    const database = seededDatabase();
    database.setSettings({ theme: 'light' });
    const manager = new InMemoryTransactionManager(database);

    await expect(
      manager.runInTransaction(async () => {
        database.setSettings({ theme: 'dark' });
        throw new Error('fallo tras cambiar ajustes');
      }),
    ).rejects.toThrow('fallo tras cambiar ajustes');

    expect(database.getSettings<{ theme: string }>()).toEqual({ theme: 'light' });
  });

  test('revierte los borrados realizados dentro de la operación fallida', async () => {
    const database = seededDatabase();
    const manager = new InMemoryTransactionManager(database);

    await expect(
      manager.runInTransaction(async () => {
        database.collection<Row>('products').delete('product-1');
        throw new Error('fallo tras borrar');
      }),
    ).rejects.toThrow('fallo tras borrar');

    expect(database.collection<Row>('products').get('product-1')).toEqual(row('product-1', 1));
  });

  test('la primera transacción define la unidad: un fallo en la anidada revierte las escrituras de ambas', async () => {
    const database = seededDatabase();
    const manager = new InMemoryTransactionManager(database);

    await expect(
      manager.runInTransaction(async () => {
        database.collection<Row>('products').set('product-2', row('product-2', 2));
        await manager.runInTransaction(async () => {
          database.collection<Row>('reminders').set('reminder-1', row('reminder-1', 5));
          throw new Error('fallo en la transacción anidada');
        });
      }),
    ).rejects.toThrow('fallo en la transacción anidada');

    expect(database.collection<Row>('products').has('product-2')).toBe(false);
    expect(database.collection<Row>('reminders').has('reminder-1')).toBe(false);
  });

  test('queda operativo tras un rollback: la siguiente transacción parte del estado restaurado', async () => {
    const database = seededDatabase();
    const manager = new InMemoryTransactionManager(database);

    await expect(
      manager.runInTransaction(async () => {
        database.collection<Row>('products').delete('product-1');
        throw new Error('fallo inicial');
      }),
    ).rejects.toThrow('fallo inicial');

    await manager.runInTransaction(async () => {
      database.collection<Row>('products').set('product-3', row('product-3', 3));
    });

    expect(database.collection<Row>('products').get('product-1')).toEqual(row('product-1', 1));
    expect(database.collection<Row>('products').get('product-3')).toEqual(row('product-3', 3));
  });

  test('un snapshot manual tomado fuera de la transacción no interfiere con el rollback', async () => {
    const database = seededDatabase();
    const manager = new InMemoryTransactionManager(database);
    const manualSnapshot: DemoSnapshot = database.snapshot();

    await expect(
      manager.runInTransaction(async () => {
        database.collection<Row>('products').set('product-2', row('product-2', 2));
        throw new Error('fallo');
      }),
    ).rejects.toThrow('fallo');

    database.restore(manualSnapshot);

    expect(database.collection<Row>('products').has('product-2')).toBe(false);
    expect(database.collection<Row>('products').get('product-1')).toEqual(row('product-1', 1));
  });
});
