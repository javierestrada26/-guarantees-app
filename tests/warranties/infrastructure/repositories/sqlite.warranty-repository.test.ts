import type { SQLiteDatabase } from 'expo-sqlite';
import {
  createWarranty,
  type Warranty,
} from '../../../../src/warranties/domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../../../src/warranties/domain/repositories/warranty.repository';
import type { WarrantyQueryRow } from '../../../../src/warranties/infrastructure/mappers/warranty.mapper';
import { SQLiteWarrantyRepository } from '../../../../src/warranties/infrastructure/repositories/sqlite.warranty-repository';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/** Lecturas exactas que debe ejecutar el repositorio (con INNER JOIN). */
const SELECT_BY_ID = `
SELECT warranties.*, products.purchase_date AS product_purchase_date
FROM warranties
INNER JOIN products ON warranties.product_id = products.id
WHERE warranties.id = ?;
`;

const SELECT_ALL = `
SELECT warranties.*, products.purchase_date AS product_purchase_date
FROM warranties
INNER JOIN products ON warranties.product_id = products.id;
`;

const SELECT_BY_PRODUCT_ID = `
SELECT warranties.*, products.purchase_date AS product_purchase_date
FROM warranties
INNER JOIN products ON warranties.product_id = products.id
WHERE warranties.product_id = ?;
`;

const DELETE_BY_ID = 'DELETE FROM warranties WHERE id = ?;';

/** Fila de lectura completa con todos los opcionales informados. */
function fullQueryRow(): WarrantyQueryRow {
  return {
    id: 'warranty-1',
    product_id: 'product-1',
    type: 'manufacturer',
    provider: 'LG',
    start_date: '2026-11-20',
    duration_months: 12,
    end_date: '2027-11-20',
    policy_number: 'POL-001',
    coverage: 'Piezas y mano de obra',
    contact_phone: '+52 55 1234 5678',
    contact_email: 'garantias@lg.com',
    is_archived: 0,
    created_at: '2026-11-21',
    updated_at: '2026-11-21',
    product_purchase_date: '2026-11-15',
  };
}

/** Fila de lectura archivada y con todos los opcionales a `NULL`. */
function minimalQueryRow(): WarrantyQueryRow {
  return {
    id: 'warranty-2',
    product_id: 'product-2',
    type: 'store',
    provider: 'Amazon',
    start_date: '2026-11-20',
    duration_months: 6,
    end_date: '2027-05-20',
    policy_number: null,
    coverage: null,
    contact_phone: null,
    contact_email: null,
    is_archived: 1,
    created_at: '2026-11-22',
    updated_at: '2026-11-23',
    product_purchase_date: '2026-11-20',
  };
}

/** Garantía de dominio equivalente a `fullQueryRow()`. */
const fullWarranty: Warranty = {
  id: 'warranty-1',
  productId: 'product-1',
  type: 'manufacturer',
  provider: 'LG',
  startDate: '2026-11-20',
  durationMonths: 12,
  endDate: '2027-11-20',
  policyNumber: 'POL-001',
  coverage: 'Piezas y mano de obra',
  contactPhone: '+52 55 1234 5678',
  contactEmail: 'garantias@lg.com',
  isArchived: false,
  createdAt: '2026-11-21',
  updatedAt: '2026-11-21',
};

/** Garantía de dominio equivalente a `minimalQueryRow()`, sin opcionales. */
const minimalWarranty: Warranty = {
  id: 'warranty-2',
  productId: 'product-2',
  type: 'store',
  provider: 'Amazon',
  startDate: '2026-11-20',
  durationMonths: 6,
  endDate: '2027-05-20',
  isArchived: true,
  createdAt: '2026-11-22',
  updatedAt: '2026-11-23',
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
 * `WarrantyRepository`.
 */
function createRepository() {
  const double = createDatabaseDouble();
  const repository: WarrantyRepository = new SQLiteWarrantyRepository(
    double.db,
  );
  return { repository, ...double };
}

describe('SQLiteWarrantyRepository', () => {
  describe('findById', () => {
    test('rehidrata la fila existente con INNER JOIN a products', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(fullQueryRow());

      const found = await repository.findById('warranty-1');

      expect(getFirstAsync).toHaveBeenCalledTimes(1);
      expect(getFirstAsync).toHaveBeenCalledWith(SELECT_BY_ID, ['warranty-1']);
      expect(found).toEqual(fullWarranty);
    });

    test('devuelve null cuando la fila no existe', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(null);

      await expect(repository.findById('warranty-inexistente')).resolves.toBeNull();
      expect(getFirstAsync).toHaveBeenCalledWith(
        SELECT_BY_ID,
        ['warranty-inexistente'],
      );
    });

    test('propaga el DomainValidationError del mapper al rehidratar una fila corrupta', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue({
        ...fullQueryRow(),
        duration_months: 0,
      });

      await expect(repository.findById('warranty-1')).rejects.toBeInstanceOf(
        DomainValidationError,
      );
    });
  });

  describe('findAll', () => {
    test('devuelve todas las filas transformadas, con INNER JOIN y sin ORDER BY', async () => {
      const { repository, getAllAsync } = createRepository();
      getAllAsync.mockResolvedValue([fullQueryRow(), minimalQueryRow()]);

      const warranties = await repository.findAll();

      expect(getAllAsync).toHaveBeenCalledTimes(1);
      expect(getAllAsync).toHaveBeenCalledWith(SELECT_ALL);
      expect(SELECT_ALL).not.toContain('ORDER BY');
      expect(warranties).toEqual([fullWarranty, minimalWarranty]);
    });
  });

  describe('findByProductId', () => {
    test('consulta por producto con parámetros', async () => {
      const { repository, getAllAsync } = createRepository();
      getAllAsync.mockResolvedValue([fullQueryRow()]);

      const warranties = await repository.findByProductId('product-1');

      expect(getAllAsync).toHaveBeenCalledTimes(1);
      expect(getAllAsync).toHaveBeenCalledWith(
        SELECT_BY_PRODUCT_ID,
        ['product-1'],
      );
      expect(warranties).toEqual([fullWarranty]);
    });
  });

  describe('save', () => {
    test('inserta o actualiza por conflicto de id con los parámetros del mapper', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createWarranty(fullWarranty, '2026-11-15'));

      expect(runAsync).toHaveBeenCalledTimes(1);
      expect(runAsync).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT(id) DO UPDATE'),
        [
          'warranty-1',
          'product-1',
          'manufacturer',
          'LG',
          '2026-11-20',
          12,
          '2027-11-20',
          'POL-001',
          'Piezas y mano de obra',
          '+52 55 1234 5678',
          'garantias@lg.com',
          0,
          '2026-11-21',
          '2026-11-21',
        ],
      );
    });

    test('persiste los opcionales ausentes como NULL', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createWarranty(minimalWarranty, '2026-11-20'));

      const params = runAsync.mock.calls[0]?.[1];
      expect(params).toEqual([
        'warranty-2',
        'product-2',
        'store',
        'Amazon',
        '2026-11-20',
        6,
        '2027-05-20',
        null,
        null,
        null,
        null,
        1,
        '2026-11-22',
        '2026-11-23',
      ]);
    });

    test('no sobrescribe product_id ni created_at al actualizar una fila existente', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createWarranty(fullWarranty, '2026-11-15'));

      const source = String(runAsync.mock.calls[0]?.[0]);
      expect(source).toContain('ON CONFLICT(id) DO UPDATE SET');
      expect(source).toContain('updated_at = excluded.updated_at');
      expect(source).toContain('end_date = excluded.end_date');
      expect(source).not.toContain('product_id =');
      expect(source).not.toContain('created_at =');
    });

    test('propaga sin envolver el error de SQLite al violar una clave foránea', async () => {
      const { repository, runAsync } = createRepository();
      const failure = new Error(
        'SQLITE_CONSTRAINT: FOREIGN KEY constraint failed',
      );
      runAsync.mockRejectedValue(failure);

      await expect(
        repository.save(createWarranty(fullWarranty, '2026-11-15')),
      ).rejects.toBe(failure);
      expect(runAsync).toHaveBeenCalledTimes(1);
    });
  });

  describe('delete', () => {
    test('borra por id con parámetros, sin comprobar el número de cambios', async () => {
      const { repository, runAsync } = createRepository();

      await repository.delete('warranty-1');

      expect(runAsync).toHaveBeenCalledTimes(1);
      expect(runAsync).toHaveBeenCalledWith(DELETE_BY_ID, ['warranty-1']);
    });

    test('no falla cuando el identificador no existe', async () => {
      const { repository, runAsync } = createRepository();
      runAsync.mockResolvedValue({ changes: 0 });

      await expect(
        repository.delete('warranty-inexistente'),
      ).resolves.toBeUndefined();
      expect(runAsync).toHaveBeenCalledTimes(1);
    });
  });
});
