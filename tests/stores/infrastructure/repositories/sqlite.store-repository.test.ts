import type { SQLiteDatabase } from 'expo-sqlite';
import {
  createStore,
  type Store,
} from '../../../../src/stores/domain/entities/store.entity';
import type { StoreRepository } from '../../../../src/stores/domain/repositories/store.repository';
import type { StoreRow } from '../../../../src/stores/infrastructure/mappers/store.mapper';
import { SQLiteStoreRepository } from '../../../../src/stores/infrastructure/repositories/sqlite.store-repository';

/** Fila con todos los campos opcionales informados. */
function fullRow(): StoreRow {
  return {
    id: 'store-amazon',
    name: 'Amazon',
    website: 'https://www.amazon.com',
    phone: '+34 600 000 000',
    email: 'soporte@amazon.com',
    address: 'Calle Ejemplo 1',
    created_at: '2026-12-01',
  };
}

/** Fila con todos los campos opcionales a `NULL`. */
function nullsRow(): StoreRow {
  return {
    id: 'store-local',
    name: 'Tienda local',
    website: null,
    phone: null,
    email: null,
    address: null,
    created_at: '2026-12-02',
  };
}

/** Tienda de dominio equivalente a `fullRow()`. */
const fullStore: Store = {
  id: 'store-amazon',
  name: 'Amazon',
  website: 'https://www.amazon.com',
  phone: '+34 600 000 000',
  email: 'soporte@amazon.com',
  address: 'Calle Ejemplo 1',
  createdAt: '2026-12-01',
};

/** Tienda de dominio equivalente a `nullsRow()`, sin opcionales. */
const optionalsStore: Store = {
  id: 'store-local',
  name: 'Tienda local',
  createdAt: '2026-12-02',
};

/** Doble de `SQLiteDatabase`: solo los métodos que usa el repositorio. */
function createDatabaseDouble(): {
  db: SQLiteDatabase;
  getFirstAsync: jest.Mock;
  getAllAsync: jest.Mock;
  runAsync: jest.Mock;
} {
  const getFirstAsync = jest.fn();
  const getAllAsync = jest.fn();
  const runAsync = jest.fn().mockResolvedValue(undefined);
  const db = {
    getFirstAsync,
    getAllAsync,
    runAsync,
  } as unknown as SQLiteDatabase;
  return { db, getFirstAsync, getAllAsync, runAsync };
}

/**
 * Crea el repositorio con su doble. La anotación con el contrato de
 * dominio hace que TypeScript verifique en compilación que implementa
 * `StoreRepository`.
 */
function createRepository() {
  const double = createDatabaseDouble();
  const repository: StoreRepository = new SQLiteStoreRepository(double.db);
  return { repository, ...double };
}

describe('SQLiteStoreRepository', () => {
  describe('findById', () => {
    test('rehidrata la fila existente mediante el mapper', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(fullRow());

      const found = await repository.findById('store-amazon');

      expect(getFirstAsync).toHaveBeenCalledTimes(1);
      expect(getFirstAsync).toHaveBeenCalledWith(
        'SELECT * FROM stores WHERE id = ?;',
        ['store-amazon'],
      );
      expect(found).toEqual(fullStore);
    });

    test('rehidrata los NULL de la fila como undefined', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(nullsRow());

      const found = await repository.findById('store-local');

      expect(found).toEqual(optionalsStore);
      expect(found?.website).toBeUndefined();
    });

    test('devuelve null cuando la fila no existe', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(null);

      await expect(repository.findById('store-inexistente')).resolves.toBeNull();
      expect(getFirstAsync).toHaveBeenCalledWith(
        'SELECT * FROM stores WHERE id = ?;',
        ['store-inexistente'],
      );
    });
  });

  describe('findAll', () => {
    test('devuelve todas las filas transformadas y sin ORDER BY', async () => {
      const { repository, getAllAsync } = createRepository();
      getAllAsync.mockResolvedValue([fullRow(), nullsRow()]);

      const stores = await repository.findAll();

      expect(getAllAsync).toHaveBeenCalledTimes(1);
      expect(getAllAsync).toHaveBeenCalledWith('SELECT * FROM stores;');
      expect(stores).toEqual([fullStore, optionalsStore]);
    });
  });

  describe('save', () => {
    test('inserta o actualiza por conflicto de id con los parámetros del mapper', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createStore(fullStore));

      expect(runAsync).toHaveBeenCalledTimes(1);
      expect(runAsync).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT(id) DO UPDATE'),
        [
          'store-amazon',
          'Amazon',
          'https://www.amazon.com',
          '+34 600 000 000',
          'soporte@amazon.com',
          'Calle Ejemplo 1',
          '2026-12-01',
        ],
      );
    });

    test('persiste los opcionales ausentes como NULL', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createStore(optionalsStore));

      const params = runAsync.mock.calls[0]?.[1];
      expect(params).toEqual([
        'store-local',
        'Tienda local',
        null,
        null,
        null,
        null,
        '2026-12-02',
      ]);
    });

    test('no sobrescribe created_at al actualizar una fila existente', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createStore(fullStore));

      const source = String(runAsync.mock.calls[0]?.[0]);
      expect(source).toContain('ON CONFLICT(id) DO UPDATE SET');
      expect(source).not.toContain('created_at =');
    });

    test('propaga sin envolver el error de SQLite', async () => {
      const { repository, runAsync } = createRepository();
      const failure = new Error('SQLITE_CONSTRAINT: fallo de escritura.');
      runAsync.mockRejectedValue(failure);

      await expect(repository.save(createStore(fullStore))).rejects.toBe(failure);
      expect(runAsync).toHaveBeenCalledTimes(1);
    });
  });

  describe('delete', () => {
    test('borra por id con parámetros, sin comprobar el número de cambios', async () => {
      const { repository, runAsync } = createRepository();

      await repository.delete('store-amazon');

      expect(runAsync).toHaveBeenCalledTimes(1);
      expect(runAsync).toHaveBeenCalledWith('DELETE FROM stores WHERE id = ?;', [
        'store-amazon',
      ]);
    });

    test('no falla cuando el identificador no existe', async () => {
      const { repository, runAsync } = createRepository();
      runAsync.mockResolvedValue({ changes: 0 });

      await expect(
        repository.delete('store-inexistente'),
      ).resolves.toBeUndefined();
      expect(runAsync).toHaveBeenCalledTimes(1);
    });
  });
});
