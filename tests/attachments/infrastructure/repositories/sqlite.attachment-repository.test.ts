import type { SQLiteDatabase } from 'expo-sqlite';
import {
  createAttachment,
  type Attachment,
} from '../../../../src/attachments/domain/entities/attachment.entity';
import type { AttachmentRepository } from '../../../../src/attachments/domain/repositories/attachment.repository';
import type { AttachmentRow } from '../../../../src/attachments/infrastructure/mappers/attachment.mapper';
import { SQLiteAttachmentRepository } from '../../../../src/attachments/infrastructure/repositories/sqlite.attachment-repository';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

function fullRow(): AttachmentRow {
  return {
    id: 'attachment-1',
    owner_type: 'product',
    owner_id: 'product-1',
    kind: 'receipt',
    file_uri: 'file:///documents/receipt.pdf',
    file_name: 'receipt.pdf',
    mime_type: 'application/pdf',
    size_bytes: 204800,
    created_at: '2026-12-01',
  };
}

function imageRow(): AttachmentRow {
  return {
    id: 'attachment-2',
    owner_type: 'product',
    owner_id: 'product-1',
    kind: 'photo',
    file_uri: 'file:///photos/product.jpg',
    file_name: 'product.jpg',
    mime_type: 'image/jpeg',
    size_bytes: 1024,
    created_at: '2026-12-02',
  };
}

const fullAttachment: Attachment = {
  id: 'attachment-1',
  ownerType: 'product',
  ownerId: 'product-1',
  kind: 'receipt',
  fileUri: 'file:///documents/receipt.pdf',
  fileName: 'receipt.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 204800,
  createdAt: '2026-12-01',
};

const imageAttachment: Attachment = {
  id: 'attachment-2',
  ownerType: 'product',
  ownerId: 'product-1',
  kind: 'photo',
  fileUri: 'file:///photos/product.jpg',
  fileName: 'product.jpg',
  mimeType: 'image/jpeg',
  sizeBytes: 1024,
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

/** La anotación comprueba en compilación que se implementa el contrato. */
function createRepository() {
  const double = createDatabaseDouble();
  const repository: AttachmentRepository = new SQLiteAttachmentRepository(
    double.db,
  );
  return { repository, ...double };
}

describe('SQLiteAttachmentRepository', () => {
  describe('findById', () => {
    test('rehidrata la fila existente mediante el mapper', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(fullRow());

      const found = await repository.findById('attachment-1');

      expect(getFirstAsync).toHaveBeenCalledTimes(1);
      expect(getFirstAsync).toHaveBeenCalledWith(
        'SELECT * FROM attachments WHERE id = ?;',
        ['attachment-1'],
      );
      expect(found).toEqual(fullAttachment);
    });

    test('devuelve null cuando la fila no existe', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(null);

      await expect(
        repository.findById('attachment-inexistente'),
      ).resolves.toBeNull();
      expect(getFirstAsync).toHaveBeenCalledWith(
        'SELECT * FROM attachments WHERE id = ?;',
        ['attachment-inexistente'],
      );
    });

    test('propaga el error del mapper cuando la fila está corrupta', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue({ ...fullRow(), size_bytes: 0 });

      await expect(
        repository.findById('attachment-1'),
      ).rejects.toBeInstanceOf(DomainValidationError);
    });

    test('propaga sin envolver el error de SQLite', async () => {
      const { repository, getFirstAsync } = createRepository();
      const failure = new Error('SQLITE_CANTOPEN: lectura no disponible.');
      getFirstAsync.mockRejectedValue(failure);

      await expect(repository.findById('attachment-1')).rejects.toBe(failure);
    });
  });

  describe('findAll', () => {
    test('devuelve todas las filas transformadas y sin ORDER BY', async () => {
      const { repository, getAllAsync } = createRepository();
      getAllAsync.mockResolvedValue([fullRow(), imageRow()]);

      const attachments = await repository.findAll();

      expect(getAllAsync).toHaveBeenCalledTimes(1);
      expect(getAllAsync).toHaveBeenCalledWith('SELECT * FROM attachments;');
      expect(attachments).toEqual([fullAttachment, imageAttachment]);
    });

    test('propaga sin envolver el error de SQLite', async () => {
      const { repository, getAllAsync } = createRepository();
      const failure = new Error('SQLITE_IOERR: fallo de lectura.');
      getAllAsync.mockRejectedValue(failure);

      await expect(repository.findAll()).rejects.toBe(failure);
    });
  });

  describe('findByOwner', () => {
    test('consulta owner_type y owner_id con parámetros y sin ORDER BY', async () => {
      const { repository, getAllAsync } = createRepository();
      getAllAsync.mockResolvedValue([fullRow(), imageRow()]);

      const attachments = await repository.findByOwner('product', 'product-1');

      expect(getAllAsync).toHaveBeenCalledTimes(1);
      expect(getAllAsync).toHaveBeenCalledWith(
        'SELECT * FROM attachments WHERE owner_type = ? AND owner_id = ?;',
        ['product', 'product-1'],
      );
      expect(attachments).toEqual([fullAttachment, imageAttachment]);
    });

    test('propaga sin envolver el error de SQLite', async () => {
      const { repository, getAllAsync } = createRepository();
      const failure = new Error('SQLITE_IOERR: fallo al consultar el dueño.');
      getAllAsync.mockRejectedValue(failure);

      await expect(
        repository.findByOwner('product', 'product-1'),
      ).rejects.toBe(failure);
    });
  });

  describe('save', () => {
    test('inserta o actualiza por conflicto de id con todos los parámetros', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createAttachment(fullAttachment));

      expect(runAsync).toHaveBeenCalledTimes(1);
      expect(runAsync).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT(id) DO UPDATE SET'),
        [
          'attachment-1',
          'product',
          'product-1',
          'receipt',
          'file:///documents/receipt.pdf',
          'receipt.pdf',
          'application/pdf',
          204800,
          '2026-12-01',
        ],
      );
      expect(String(runAsync.mock.calls[0]?.[0])).toContain(
        'INSERT INTO attachments',
      );
    });

    test('actualiza dueño, tipo y metadatos sin sobrescribir id ni created_at', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createAttachment(fullAttachment));

      const source = String(runAsync.mock.calls[0]?.[0]);
      const updateColumns = [
        'owner_type',
        'owner_id',
        'kind',
        'file_uri',
        'file_name',
        'mime_type',
        'size_bytes',
      ];
      updateColumns.forEach((column) => {
        expect(source).toContain(`${column} = excluded.${column}`);
      });
      expect(source).not.toContain('id = excluded.id');
      expect(source).not.toContain('created_at =');
    });

    test('propaga sin envolver el error de SQLite', async () => {
      const { repository, runAsync } = createRepository();
      const failure = new Error('SQLITE_CONSTRAINT: fallo de escritura.');
      runAsync.mockRejectedValue(failure);

      await expect(
        repository.save(createAttachment(fullAttachment)),
      ).rejects.toBe(failure);
      expect(runAsync).toHaveBeenCalledTimes(1);
    });
  });

  describe('delete', () => {
    test('borra solamente la fila indicada con parámetros', async () => {
      const { repository, runAsync } = createRepository();

      await repository.delete('attachment-1');

      expect(runAsync).toHaveBeenCalledTimes(1);
      expect(runAsync).toHaveBeenCalledWith(
        'DELETE FROM attachments WHERE id = ?;',
        ['attachment-1'],
      );
    });

    test('no falla ni comprueba cambios cuando el identificador no existe', async () => {
      const { repository, runAsync } = createRepository();
      runAsync.mockResolvedValue({ changes: 0 });

      await expect(
        repository.delete('attachment-inexistente'),
      ).resolves.toBeUndefined();
      expect(runAsync).toHaveBeenCalledTimes(1);
    });

    test('propaga sin envolver el error de SQLite', async () => {
      const { repository, runAsync } = createRepository();
      const failure = new Error('SQLITE_IOERR: fallo de borrado.');
      runAsync.mockRejectedValue(failure);

      await expect(repository.delete('attachment-1')).rejects.toBe(failure);
    });
  });
});
