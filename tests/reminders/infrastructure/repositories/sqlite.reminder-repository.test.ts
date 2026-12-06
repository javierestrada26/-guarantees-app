import type { SQLiteDatabase } from 'expo-sqlite';
import {
  createReminder,
  type Reminder,
} from '../../../../src/reminders/domain/entities/reminder.entity';
import type { ReminderRepository } from '../../../../src/reminders/domain/repositories/reminder.repository';
import type { ReminderQueryRow } from '../../../../src/reminders/infrastructure/mappers/reminder.mapper';
import { SQLiteReminderRepository } from '../../../../src/reminders/infrastructure/repositories/sqlite.reminder-repository';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/** Lecturas exactas que debe ejecutar el repositorio (con INNER JOIN). */
const SELECT_BY_ID = `
SELECT reminders.*, warranties.end_date AS warranty_end_date
FROM reminders
INNER JOIN warranties ON reminders.warranty_id = warranties.id
WHERE reminders.id = ?;
`;

const SELECT_ALL = `
SELECT reminders.*, warranties.end_date AS warranty_end_date
FROM reminders
INNER JOIN warranties ON reminders.warranty_id = warranties.id;
`;

const SELECT_BY_WARRANTY_ID = `
SELECT reminders.*, warranties.end_date AS warranty_end_date
FROM reminders
INNER JOIN warranties ON reminders.warranty_id = warranties.id
WHERE reminders.warranty_id = ?;
`;

const DELETE_BY_ID = 'DELETE FROM reminders WHERE id = ?;';

/** Fila de lectura completa con `notification_id` informado. */
function fullQueryRow(): ReminderQueryRow {
  return {
    id: 'reminder-1',
    warranty_id: 'warranty-1',
    offset_days: 30,
    fire_at: '2027-04-20',
    notification_id: 'notif-1',
    status: 'scheduled',
    created_at: '2026-11-22',
    warranty_end_date: '2027-05-20',
  };
}

/** Fila de lectura cancelada y sin `notification_id`. */
function minimalQueryRow(): ReminderQueryRow {
  return {
    id: 'reminder-2',
    warranty_id: 'warranty-2',
    offset_days: 7,
    fire_at: '2027-05-13',
    notification_id: null,
    status: 'cancelled',
    created_at: '2026-11-23',
    warranty_end_date: '2027-05-20',
  };
}

/** Recordatorio de dominio equivalente a `fullQueryRow()`. */
const fullReminder: Reminder = {
  id: 'reminder-1',
  warrantyId: 'warranty-1',
  offsetDays: 30,
  fireAt: '2027-04-20',
  notificationId: 'notif-1',
  status: 'scheduled',
  createdAt: '2026-11-22',
};

/** Recordatorio de dominio equivalente a `minimalQueryRow()`. */
const minimalReminder: Reminder = {
  id: 'reminder-2',
  warrantyId: 'warranty-2',
  offsetDays: 7,
  fireAt: '2027-05-13',
  status: 'cancelled',
  createdAt: '2026-11-23',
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
 * `ReminderRepository`.
 */
function createRepository() {
  const double = createDatabaseDouble();
  const repository: ReminderRepository = new SQLiteReminderRepository(
    double.db,
  );
  return { repository, ...double };
}

describe('SQLiteReminderRepository', () => {
  describe('findById', () => {
    test('rehidrata la fila existente con INNER JOIN a warranties', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(fullQueryRow());

      const found = await repository.findById('reminder-1');

      expect(getFirstAsync).toHaveBeenCalledTimes(1);
      expect(getFirstAsync).toHaveBeenCalledWith(SELECT_BY_ID, ['reminder-1']);
      expect(found).toEqual(fullReminder);
    });

    test('devuelve null cuando la fila no existe', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(null);

      await expect(repository.findById('reminder-inexistente')).resolves.toBeNull();
      expect(getFirstAsync).toHaveBeenCalledWith(
        SELECT_BY_ID,
        ['reminder-inexistente'],
      );
    });

    test('propaga el DomainValidationError del mapper al rehidratar una fila corrupta', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue({ ...fullQueryRow(), offset_days: 0 });

      await expect(repository.findById('reminder-1')).rejects.toBeInstanceOf(
        DomainValidationError,
      );
    });
  });

  describe('findAll', () => {
    test('devuelve todas las filas transformadas, con INNER JOIN y sin ORDER BY', async () => {
      const { repository, getAllAsync } = createRepository();
      getAllAsync.mockResolvedValue([fullQueryRow(), minimalQueryRow()]);

      const reminders = await repository.findAll();

      expect(getAllAsync).toHaveBeenCalledTimes(1);
      expect(getAllAsync).toHaveBeenCalledWith(SELECT_ALL);
      expect(SELECT_ALL).not.toContain('ORDER BY');
      expect(reminders).toEqual([fullReminder, minimalReminder]);
    });
  });

  describe('findByWarrantyId', () => {
    test('consulta por garantía con parámetros', async () => {
      const { repository, getAllAsync } = createRepository();
      getAllAsync.mockResolvedValue([fullQueryRow()]);

      const reminders = await repository.findByWarrantyId('warranty-1');

      expect(getAllAsync).toHaveBeenCalledTimes(1);
      expect(getAllAsync).toHaveBeenCalledWith(
        SELECT_BY_WARRANTY_ID,
        ['warranty-1'],
      );
      expect(reminders).toEqual([fullReminder]);
    });
  });

  describe('save', () => {
    test('inserta o actualiza por conflicto de id con los parámetros del mapper', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createReminder(fullReminder, '2027-05-20'));

      expect(runAsync).toHaveBeenCalledTimes(1);
      expect(runAsync).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT(id) DO UPDATE'),
        [
          'reminder-1',
          'warranty-1',
          30,
          '2027-04-20',
          'notif-1',
          'scheduled',
          '2026-11-22',
        ],
      );
    });

    test('persiste el notificationId ausente como NULL', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createReminder(minimalReminder, '2027-05-20'));

      const params = runAsync.mock.calls[0]?.[1];
      expect(params).toEqual([
        'reminder-2',
        'warranty-2',
        7,
        '2027-05-13',
        null,
        'cancelled',
        '2026-11-23',
      ]);
    });

    test('el upsert actualiza solamente notification_id y status', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createReminder(fullReminder, '2027-05-20'));

      const source = String(runAsync.mock.calls[0]?.[0]);
      expect(source).toContain('ON CONFLICT(id) DO UPDATE SET');
      expect(source).toContain('notification_id = excluded.notification_id');
      expect(source).toContain('status = excluded.status');
      expect(source).not.toContain('warranty_id =');
      expect(source).not.toContain('offset_days =');
      expect(source).not.toContain('fire_at =');
      expect(source).not.toContain('created_at =');
    });

    test('propaga sin envolver el error de SQLite al violar una clave foránea', async () => {
      const { repository, runAsync } = createRepository();
      const failure = new Error(
        'SQLITE_CONSTRAINT: FOREIGN KEY constraint failed',
      );
      runAsync.mockRejectedValue(failure);

      await expect(
        repository.save(createReminder(fullReminder, '2027-05-20')),
      ).rejects.toBe(failure);
      expect(runAsync).toHaveBeenCalledTimes(1);
    });
  });

  describe('delete', () => {
    test('borra por id con parámetros, sin comprobar el número de cambios', async () => {
      const { repository, runAsync } = createRepository();

      await repository.delete('reminder-1');

      expect(runAsync).toHaveBeenCalledTimes(1);
      expect(runAsync).toHaveBeenCalledWith(DELETE_BY_ID, ['reminder-1']);
    });

    test('no falla cuando el identificador no existe', async () => {
      const { repository, runAsync } = createRepository();
      runAsync.mockResolvedValue({ changes: 0 });

      await expect(
        repository.delete('reminder-inexistente'),
      ).resolves.toBeUndefined();
      expect(runAsync).toHaveBeenCalledTimes(1);
    });
  });
});
