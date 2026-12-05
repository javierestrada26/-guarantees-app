import type { SQLiteDatabase } from 'expo-sqlite';
import {
  createCategory,
  SYSTEM_CATEGORY_SEEDS,
  type Category,
} from '../../../../src/categories/domain/entities/category.entity';
import type { CategoryRepository } from '../../../../src/categories/domain/repositories/category.repository';
import type { CategoryRow } from '../../../../src/categories/infrastructure/mappers/category.mapper';
import { SQLiteCategoryRepository } from '../../../../src/categories/infrastructure/repositories/sqlite.category-repository';

/** Fila de una categoría de usuario, como la devolvería SQLite. */
function userRow(): CategoryRow {
  return {
    id: 'category-user-herramientas',
    name: 'Herramientas',
    icon: 'wrench.and.screwdriver',
    color: '#FF9500',
    default_warranty_months: 12,
    is_system: 0,
    created_at: '2026-12-01',
  };
}

/** Fila de una categoría del sistema, como la dejan las semillas. */
function systemRow(): CategoryRow {
  return {
    id: 'category-system-electronica',
    name: 'Electrónica',
    icon: 'tv',
    color: '#5856D6',
    default_warranty_months: 12,
    is_system: 1,
    created_at: '2026-01-01',
  };
}

/** Categoría de dominio equivalente a `userRow()`. */
const userCategory: Category = {
  id: 'category-user-herramientas',
  name: 'Herramientas',
  icon: 'wrench.and.screwdriver',
  color: '#FF9500',
  defaultWarrantyMonths: 12,
  isSystem: false,
  createdAt: '2026-12-01',
};

/** Categoría de dominio equivalente a `systemRow()`. */
const systemCategory: Category = {
  id: 'category-system-electronica',
  name: 'Electrónica',
  icon: 'tv',
  color: '#5856D6',
  defaultWarrantyMonths: 12,
  isSystem: true,
  createdAt: '2026-01-01',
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
 * `CategoryRepository`.
 */
function createRepository() {
  const double = createDatabaseDouble();
  const repository: CategoryRepository = new SQLiteCategoryRepository(
    double.db,
  );
  return { repository, ...double };
}

describe('SQLiteCategoryRepository', () => {
  describe('findById', () => {
    test('rehidrata la fila existente mediante el mapper', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(userRow());

      const found = await repository.findById('category-user-herramientas');

      expect(getFirstAsync).toHaveBeenCalledTimes(1);
      expect(getFirstAsync).toHaveBeenCalledWith(
        'SELECT * FROM categories WHERE id = ?;',
        ['category-user-herramientas'],
      );
      expect(found).toEqual(userCategory);
    });

    test('devuelve null cuando la fila no existe', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(null);

      await expect(
        repository.findById('category-inexistente'),
      ).resolves.toBeNull();
      expect(getFirstAsync).toHaveBeenCalledWith(
        'SELECT * FROM categories WHERE id = ?;',
        ['category-inexistente'],
      );
    });
  });

  describe('findAll', () => {
    test('devuelve todas las filas transformadas y sin ORDER BY', async () => {
      const { repository, getAllAsync } = createRepository();
      getAllAsync.mockResolvedValue([userRow(), systemRow()]);

      const categories = await repository.findAll();

      expect(getAllAsync).toHaveBeenCalledTimes(1);
      expect(getAllAsync).toHaveBeenCalledWith('SELECT * FROM categories;');
      expect(categories).toEqual([userCategory, systemCategory]);
    });
  });

  describe('save', () => {
    test('inserta o actualiza por conflicto de id con los parámetros del mapper', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createCategory(userCategory));

      expect(runAsync).toHaveBeenCalledTimes(1);
      expect(runAsync).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT(id) DO UPDATE'),
        [
          'category-user-herramientas',
          'Herramientas',
          'wrench.and.screwdriver',
          '#FF9500',
          12,
          0,
          '2026-12-01',
        ],
      );
    });

    test('no sobrescribe created_at al actualizar una fila existente', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createCategory(userCategory));

      const source = String(runAsync.mock.calls[0]?.[0]);
      expect(source).toContain('ON CONFLICT(id) DO UPDATE SET');
      expect(source).not.toContain('created_at =');
    });

    test('propaga sin envolver el error de SQLite que protege una semilla del sistema', async () => {
      const { repository, runAsync } = createRepository();
      const seed = SYSTEM_CATEGORY_SEEDS[0];
      const failure = new Error(
        'SQLITE_CONSTRAINT: No se pueden modificar las categorías del sistema.',
      );
      runAsync.mockRejectedValue(failure);

      await expect(repository.save(seed)).rejects.toBe(failure);
      expect(runAsync).toHaveBeenCalledTimes(1);
    });
  });

  describe('delete', () => {
    test('borra por id con parámetros, sin comprobar el número de cambios', async () => {
      const { repository, runAsync } = createRepository();

      await repository.delete('category-user-herramientas');

      expect(runAsync).toHaveBeenCalledTimes(1);
      expect(runAsync).toHaveBeenCalledWith(
        'DELETE FROM categories WHERE id = ?;',
        ['category-user-herramientas'],
      );
    });

    test('no falla cuando el identificador no existe', async () => {
      const { repository, runAsync } = createRepository();
      runAsync.mockResolvedValue({ changes: 0 });

      await expect(
        repository.delete('category-inexistente'),
      ).resolves.toBeUndefined();
      expect(runAsync).toHaveBeenCalledTimes(1);
    });
  });
});
