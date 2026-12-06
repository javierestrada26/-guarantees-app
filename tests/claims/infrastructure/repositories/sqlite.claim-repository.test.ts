import type { SQLiteDatabase } from 'expo-sqlite';
import { type Claim } from '../../../../src/claims/domain/entities/claim.entity';
import type { ClaimRepository } from '../../../../src/claims/domain/repositories/claim.repository';
import type { ClaimQueryRow } from '../../../../src/claims/infrastructure/mappers/claim.mapper';
import { SQLiteClaimRepository } from '../../../../src/claims/infrastructure/repositories/sqlite.claim-repository';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/**
 * Columnas de la garantía unida con prefijo `warranty_` más la fecha de
 * compra del producto (verbatims del repositorio).
 */
const JOINED_CONTEXT = `
  warranties.product_id AS warranty_product_id,
  warranties.type AS warranty_type,
  warranties.provider AS warranty_provider,
  warranties.start_date AS warranty_start_date,
  warranties.duration_months AS warranty_duration_months,
  warranties.end_date AS warranty_end_date,
  warranties.policy_number AS warranty_policy_number,
  warranties.coverage AS warranty_coverage,
  warranties.contact_phone AS warranty_contact_phone,
  warranties.contact_email AS warranty_contact_email,
  warranties.is_archived AS warranty_is_archived,
  warranties.created_at AS warranty_created_at,
  warranties.updated_at AS warranty_updated_at,
  products.purchase_date AS product_purchase_date`;

/** Lecturas exactas que debe ejecutar el repositorio (join doble). */
const SELECT_BY_ID = `
SELECT claims.*,${JOINED_CONTEXT}
FROM claims
INNER JOIN warranties ON claims.warranty_id = warranties.id
INNER JOIN products ON warranties.product_id = products.id
WHERE claims.id = ?;
`;

const SELECT_ALL = `
SELECT claims.*,${JOINED_CONTEXT}
FROM claims
INNER JOIN warranties ON claims.warranty_id = warranties.id
INNER JOIN products ON warranties.product_id = products.id;
`;

const SELECT_BY_WARRANTY_ID = `
SELECT claims.*,${JOINED_CONTEXT}
FROM claims
INNER JOIN warranties ON claims.warranty_id = warranties.id
INNER JOIN products ON warranties.product_id = products.id
WHERE claims.warranty_id = ?;
`;

const DELETE_BY_ID = 'DELETE FROM claims WHERE id = ?;';

/** Contexto de la garantía unida (columnas `warranty_*` y compra). */
function joinedWarrantyContext() {
  return {
    product_purchase_date: '2026-11-15',
    warranty_product_id: 'product-1',
    warranty_type: 'manufacturer' as const,
    warranty_provider: 'LG',
    warranty_start_date: '2026-11-20',
    warranty_duration_months: 12,
    warranty_end_date: '2027-11-20',
    warranty_policy_number: 'POL-001',
    warranty_coverage: 'Piezas y mano de obra',
    warranty_contact_phone: '+52 55 1234 5678',
    warranty_contact_email: 'garantias@lg.com',
    warranty_is_archived: 0 as const,
    warranty_created_at: '2026-11-21',
    warranty_updated_at: '2026-11-21',
  };
}

/** Fila de lectura de una reclamación abierta con ticket. */
function openQueryRow(): ClaimQueryRow {
  return {
    id: 'claim-1',
    warranty_id: 'warranty-1',
    issue: 'La pantalla no enciende',
    status: 'open',
    ticket_number: 'TKT-001',
    opened_at: '2026-12-01',
    resolved_at: null,
    resolution: null,
    updated_at: '2026-12-01',
    ...joinedWarrantyContext(),
  };
}

/** Fila de lectura de una reclamación resuelta. */
function resolvedQueryRow(): ClaimQueryRow {
  return {
    ...openQueryRow(),
    status: 'resolved',
    resolved_at: '2026-12-10',
    resolution: 'Reparado sin coste',
    updated_at: '2026-12-11',
  };
}

/** Reclamación de dominio equivalente a `openQueryRow()`. */
const openClaimEntity: Claim = {
  id: 'claim-1',
  warrantyId: 'warranty-1',
  issue: 'La pantalla no enciende',
  status: 'open',
  ticketNumber: 'TKT-001',
  openedAt: '2026-12-01',
  updatedAt: '2026-12-01',
};

/** Reclamación de dominio equivalente a `resolvedQueryRow()`. */
const resolvedClaimEntity: Claim = {
  id: 'claim-1',
  warrantyId: 'warranty-1',
  issue: 'La pantalla no enciende',
  status: 'resolved',
  ticketNumber: 'TKT-001',
  openedAt: '2026-12-01',
  resolvedAt: '2026-12-10',
  resolution: 'Reparado sin coste',
  updatedAt: '2026-12-11',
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
 * `ClaimRepository`.
 */
function createRepository() {
  const double = createDatabaseDouble();
  const repository: ClaimRepository = new SQLiteClaimRepository(double.db);
  return { repository, ...double };
}

describe('SQLiteClaimRepository', () => {
  describe('findById', () => {
    test('rehidrata la fila existente con el join doble a warranties y products', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(openQueryRow());

      const found = await repository.findById('claim-1');

      expect(getFirstAsync).toHaveBeenCalledTimes(1);
      expect(getFirstAsync).toHaveBeenCalledWith(SELECT_BY_ID, ['claim-1']);
      expect(found).toEqual(openClaimEntity);
    });

    test('devuelve null cuando la fila no existe', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(null);

      await expect(repository.findById('claim-inexistente')).resolves.toBeNull();
      expect(getFirstAsync).toHaveBeenCalledWith(
        SELECT_BY_ID,
        ['claim-inexistente'],
      );
    });

    test('propaga el DomainValidationError del mapper al rehidratar una fila corrupta', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue({ ...resolvedQueryRow(), resolved_at: null });

      await expect(repository.findById('claim-1')).rejects.toBeInstanceOf(
        DomainValidationError,
      );
    });
  });

  describe('findAll', () => {
    test('devuelve todas las filas transformadas, con el join doble y sin ORDER BY', async () => {
      const { repository, getAllAsync } = createRepository();
      getAllAsync.mockResolvedValue([openQueryRow(), resolvedQueryRow()]);

      const claims = await repository.findAll();

      expect(getAllAsync).toHaveBeenCalledTimes(1);
      expect(getAllAsync).toHaveBeenCalledWith(SELECT_ALL);
      // El join doble trae garantía y producto sin consultas adicionales.
      expect(SELECT_ALL).toContain(
        'INNER JOIN warranties ON claims.warranty_id = warranties.id',
      );
      expect(SELECT_ALL).toContain(
        'INNER JOIN products ON warranties.product_id = products.id',
      );
      expect(SELECT_ALL).toContain(
        'products.purchase_date AS product_purchase_date',
      );
      expect(SELECT_ALL).not.toContain('ORDER BY');
      expect(claims).toEqual([openClaimEntity, resolvedClaimEntity]);
    });
  });

  describe('findByWarrantyId', () => {
    test('consulta por garantía con parámetros', async () => {
      const { repository, getAllAsync } = createRepository();
      getAllAsync.mockResolvedValue([openQueryRow()]);

      const claims = await repository.findByWarrantyId('warranty-1');

      expect(getAllAsync).toHaveBeenCalledTimes(1);
      expect(getAllAsync).toHaveBeenCalledWith(
        SELECT_BY_WARRANTY_ID,
        ['warranty-1'],
      );
      expect(claims).toEqual([openClaimEntity]);
    });
  });

  describe('save', () => {
    test('inserta o actualiza por conflicto de id con los parámetros del mapper', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(openClaimEntity);

      expect(runAsync).toHaveBeenCalledTimes(1);
      expect(runAsync).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT(id) DO UPDATE'),
        [
          'claim-1',
          'warranty-1',
          'La pantalla no enciende',
          'open',
          'TKT-001',
          '2026-12-01',
          null,
          null,
          '2026-12-01',
        ],
      );
    });

    test('persiste el cierre de una reclamación resuelta', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(resolvedClaimEntity);

      const params = runAsync.mock.calls[0]?.[1];
      expect(params).toEqual([
        'claim-1',
        'warranty-1',
        'La pantalla no enciende',
        'resolved',
        'TKT-001',
        '2026-12-01',
        '2026-12-10',
        'Reparado sin coste',
        '2026-12-11',
      ]);
    });

    test('el upsert actualiza solamente estado y cierre, nunca la apertura', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(resolvedClaimEntity);

      const source = String(runAsync.mock.calls[0]?.[0]);
      expect(source).toContain('ON CONFLICT(id) DO UPDATE SET');
      expect(source).toContain('status = excluded.status');
      expect(source).toContain('resolved_at = excluded.resolved_at');
      expect(source).toContain('resolution = excluded.resolution');
      expect(source).toContain('updated_at = excluded.updated_at');
      expect(source).not.toContain('warranty_id =');
      expect(source).not.toContain('issue =');
      expect(source).not.toContain('ticket_number =');
      expect(source).not.toContain('opened_at =');
    });

    test('propaga sin envolver el error de SQLite al violar una clave foránea', async () => {
      const { repository, runAsync } = createRepository();
      const failure = new Error(
        'SQLITE_CONSTRAINT: FOREIGN KEY constraint failed',
      );
      runAsync.mockRejectedValue(failure);

      await expect(repository.save(openClaimEntity)).rejects.toBe(failure);
      expect(runAsync).toHaveBeenCalledTimes(1);
    });
  });

  describe('delete', () => {
    test('borra por id con parámetros, sin comprobar el número de cambios', async () => {
      const { repository, runAsync } = createRepository();

      await repository.delete('claim-1');

      expect(runAsync).toHaveBeenCalledTimes(1);
      expect(runAsync).toHaveBeenCalledWith(DELETE_BY_ID, ['claim-1']);
    });

    test('no falla cuando el identificador no existe', async () => {
      const { repository, runAsync } = createRepository();
      runAsync.mockResolvedValue({ changes: 0 });

      await expect(
        repository.delete('claim-inexistente'),
      ).resolves.toBeUndefined();
      expect(runAsync).toHaveBeenCalledTimes(1);
    });
  });
});
