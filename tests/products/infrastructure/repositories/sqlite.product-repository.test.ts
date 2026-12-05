import type { SQLiteDatabase } from 'expo-sqlite';
import {
  createProduct,
  type Product,
} from '../../../../src/products/domain/entities/product.entity';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import type { ProductRow } from '../../../../src/products/infrastructure/mappers/product.mapper';
import { SQLiteProductRepository } from '../../../../src/products/infrastructure/repositories/sqlite.product-repository';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/** Fila completa con precio y todos los opcionales informados. */
function fullRow(): ProductRow {
  return {
    id: 'product-1',
    name: 'Televisor OLED',
    brand: 'LG',
    model: 'OLED55C3',
    serial_number: 'SN-001',
    category_id: 'category-system-electronica',
    store_id: 'store-amazon',
    purchase_date: '2026-11-15',
    purchase_price_amount_cents: 150000,
    purchase_price_currency: 'MXN',
    image_uri: 'file:///imagen.png',
    notes: 'Garantía extendida contratada',
    created_at: '2026-11-16',
    updated_at: '2026-11-16',
  };
}

/** Fila sin precio y con todos los opcionales a `NULL`. */
function noPriceRow(): ProductRow {
  return {
    id: 'product-2',
    name: 'Cafetera',
    brand: null,
    model: null,
    serial_number: null,
    category_id: 'category-system-electrodomesticos',
    store_id: null,
    purchase_date: '2026-11-20',
    purchase_price_amount_cents: null,
    purchase_price_currency: null,
    image_uri: null,
    notes: null,
    created_at: '2026-11-21',
    updated_at: '2026-11-21',
  };
}

/** Producto de dominio equivalente a `fullRow()`. */
const fullProduct: Product = {
  id: 'product-1',
  name: 'Televisor OLED',
  brand: 'LG',
  model: 'OLED55C3',
  serialNumber: 'SN-001',
  categoryId: 'category-system-electronica',
  storeId: 'store-amazon',
  purchaseDate: '2026-11-15',
  purchasePrice: { amountCents: 150000, currency: 'MXN' },
  imageUri: 'file:///imagen.png',
  notes: 'Garantía extendida contratada',
  createdAt: '2026-11-16',
  updatedAt: '2026-11-16',
};

/** Producto de dominio equivalente a `noPriceRow()`, sin opcionales. */
const noPriceProduct: Product = {
  id: 'product-2',
  name: 'Cafetera',
  categoryId: 'category-system-electrodomesticos',
  purchaseDate: '2026-11-20',
  createdAt: '2026-11-21',
  updatedAt: '2026-11-21',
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
 * `ProductRepository`.
 */
function createRepository() {
  const double = createDatabaseDouble();
  const repository: ProductRepository = new SQLiteProductRepository(
    double.db,
  );
  return { repository, ...double };
}

describe('SQLiteProductRepository', () => {
  describe('findById', () => {
    test('rehidrata la fila existente mediante el mapper', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(fullRow());

      const found = await repository.findById('product-1');

      expect(getFirstAsync).toHaveBeenCalledTimes(1);
      expect(getFirstAsync).toHaveBeenCalledWith(
        'SELECT * FROM products WHERE id = ?;',
        ['product-1'],
      );
      expect(found).toEqual(fullProduct);
    });

    test('devuelve null cuando la fila no existe', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(null);

      await expect(repository.findById('product-inexistente')).resolves.toBeNull();
      expect(getFirstAsync).toHaveBeenCalledWith(
        'SELECT * FROM products WHERE id = ?;',
        ['product-inexistente'],
      );
    });

    test('propaga el DomainValidationError del mapper al rehidratar una fila corrupta', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue({
        ...fullRow(),
        purchase_price_currency: null,
      });

      await expect(repository.findById('product-1')).rejects.toBeInstanceOf(
        DomainValidationError,
      );
    });
  });

  describe('findAll', () => {
    test('devuelve todas las filas transformadas y sin ORDER BY', async () => {
      const { repository, getAllAsync } = createRepository();
      getAllAsync.mockResolvedValue([fullRow(), noPriceRow()]);

      const products = await repository.findAll();

      expect(getAllAsync).toHaveBeenCalledTimes(1);
      expect(getAllAsync).toHaveBeenCalledWith('SELECT * FROM products;');
      expect(products).toEqual([fullProduct, noPriceProduct]);
    });
  });

  describe('findByCategoryId', () => {
    test('consulta por categoría con parámetros', async () => {
      const { repository, getAllAsync } = createRepository();
      getAllAsync.mockResolvedValue([fullRow()]);

      const products = await repository.findByCategoryId(
        'category-system-electronica',
      );

      expect(getAllAsync).toHaveBeenCalledTimes(1);
      expect(getAllAsync).toHaveBeenCalledWith(
        'SELECT * FROM products WHERE category_id = ?;',
        ['category-system-electronica'],
      );
      expect(products).toEqual([fullProduct]);
    });
  });

  describe('findByStoreId', () => {
    test('consulta por tienda con parámetros', async () => {
      const { repository, getAllAsync } = createRepository();
      getAllAsync.mockResolvedValue([fullRow()]);

      const products = await repository.findByStoreId('store-amazon');

      expect(getAllAsync).toHaveBeenCalledTimes(1);
      expect(getAllAsync).toHaveBeenCalledWith(
        'SELECT * FROM products WHERE store_id = ?;',
        ['store-amazon'],
      );
      expect(products).toEqual([fullProduct]);
    });
  });

  describe('save', () => {
    test('inserta o actualiza por conflicto de id con los parámetros del mapper', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createProduct(fullProduct));

      expect(runAsync).toHaveBeenCalledTimes(1);
      expect(runAsync).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT(id) DO UPDATE'),
        [
          'product-1',
          'Televisor OLED',
          'LG',
          'OLED55C3',
          'SN-001',
          'category-system-electronica',
          'store-amazon',
          '2026-11-15',
          150000,
          'MXN',
          'file:///imagen.png',
          'Garantía extendida contratada',
          '2026-11-16',
          '2026-11-16',
        ],
      );
    });

    test('persiste la ausencia de precio como NULL en ambas columnas', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createProduct(noPriceProduct));

      const params = runAsync.mock.calls[0]?.[1];
      expect(params).toEqual([
        'product-2',
        'Cafetera',
        null,
        null,
        null,
        'category-system-electrodomesticos',
        null,
        '2026-11-20',
        null,
        null,
        null,
        null,
        '2026-11-21',
        '2026-11-21',
      ]);
    });

    test('no sobrescribe created_at al actualizar una fila existente', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createProduct(fullProduct));

      const source = String(runAsync.mock.calls[0]?.[0]);
      expect(source).toContain('ON CONFLICT(id) DO UPDATE SET');
      expect(source).toContain('updated_at = excluded.updated_at');
      expect(source).not.toContain('created_at =');
    });

    test('propaga sin envolver el error de SQLite al violar una clave foránea', async () => {
      const { repository, runAsync } = createRepository();
      const failure = new Error(
        'SQLITE_CONSTRAINT: FOREIGN KEY constraint failed',
      );
      runAsync.mockRejectedValue(failure);

      await expect(
        repository.save(createProduct(fullProduct)),
      ).rejects.toBe(failure);
      expect(runAsync).toHaveBeenCalledTimes(1);
    });
  });

  describe('delete', () => {
    test('borra por id con parámetros, sin comprobar el número de cambios', async () => {
      const { repository, runAsync } = createRepository();

      await repository.delete('product-1');

      expect(runAsync).toHaveBeenCalledTimes(1);
      expect(runAsync).toHaveBeenCalledWith(
        'DELETE FROM products WHERE id = ?;',
        ['product-1'],
      );
    });

    test('no falla cuando el identificador no existe', async () => {
      const { repository, runAsync } = createRepository();
      runAsync.mockResolvedValue({ changes: 0 });

      await expect(
        repository.delete('product-inexistente'),
      ).resolves.toBeUndefined();
      expect(runAsync).toHaveBeenCalledTimes(1);
    });
  });
});
