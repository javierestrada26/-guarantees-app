import { type Reminder } from '../../../../src/reminders/domain/entities/reminder.entity';
import {
  toReminder,
  toReminderRow,
  type ReminderQueryRow,
  type ReminderRow,
} from '../../../../src/reminders/infrastructure/mappers/reminder.mapper';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/** Fila completa con `notification_id` informado. */
function fullRow(): ReminderRow {
  return {
    id: 'reminder-1',
    warranty_id: 'warranty-1',
    offset_days: 30,
    fire_at: '2027-04-20',
    notification_id: 'notif-1',
    status: 'scheduled',
    created_at: '2026-11-22',
  };
}

/** Fila de lectura: la fila anterior más el fin de garantía unido. */
function fullQueryRow(): ReminderQueryRow {
  return { ...fullRow(), warranty_end_date: '2027-05-20' };
}

/** Fila cancelada y sin `notification_id`. */
function minimalRow(): ReminderRow {
  return {
    id: 'reminder-2',
    warranty_id: 'warranty-2',
    offset_days: 7,
    fire_at: '2027-05-13',
    notification_id: null,
    status: 'cancelled',
    created_at: '2026-11-23',
  };
}

/** Fila de lectura de la fila mínima, sobre la misma garantía. */
function minimalQueryRow(): ReminderQueryRow {
  return { ...minimalRow(), warranty_end_date: '2027-05-20' };
}

/** Recordatorio de dominio equivalente a `fullRow()`. */
const fullReminder: Reminder = {
  id: 'reminder-1',
  warrantyId: 'warranty-1',
  offsetDays: 30,
  fireAt: '2027-04-20',
  notificationId: 'notif-1',
  status: 'scheduled',
  createdAt: '2026-11-22',
};

/** Recordatorio de dominio equivalente a `minimalRow()`, sin notificación. */
const minimalReminder: Reminder = {
  id: 'reminder-2',
  warrantyId: 'warranty-2',
  offsetDays: 7,
  fireAt: '2027-05-13',
  status: 'cancelled',
  createdAt: '2026-11-23',
};

describe('toReminder', () => {
  test('convierte una fila completa en un recordatorio con notificationId', () => {
    expect(toReminder(fullQueryRow())).toEqual(fullReminder);
  });

  test('convierte notification_id NULL en undefined y conserva el estado', () => {
    const reminder = toReminder(minimalQueryRow());

    expect(reminder).toEqual(minimalReminder);
    expect(reminder.notificationId).toBeUndefined();
    expect(reminder.status).toBe('cancelled');
  });

  test('recalcula fireAt ignorando la columna almacenada', () => {
    // Simula una columna derivada escrita fuera de los repositorios:
    // la rehidratación nunca confía en ella.
    const corrupted: ReminderQueryRow = {
      ...fullQueryRow(),
      fire_at: '1999-01-01',
    };

    const reminder = toReminder(corrupted);

    expect(reminder.fireAt).toBe('2027-04-20');
  });

  test('propaga el DomainValidationError de la factoría con un offset inválido', () => {
    const row: ReminderQueryRow = { ...fullQueryRow(), offset_days: 0 };

    let thrown: unknown;
    let didThrow = false;
    try {
      toReminder(row);
    } catch (error) {
      didThrow = true;
      thrown = error;
    }

    if (!didThrow) {
      throw new Error("Se esperaba DomainValidationError con field='offsetDays'.");
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('offsetDays');
  });
});

describe('toReminderRow', () => {
  test('convierte la entidad completa conservando notification_id', () => {
    expect(toReminderRow(fullReminder)).toEqual(fullRow());
  });

  test('convierte el notificationId ausente en NULL', () => {
    const row = toReminderRow(minimalReminder);

    expect(row).toEqual(minimalRow());
    expect(row.notification_id).toBeNull();
  });
});

describe('recorrido bidireccional', () => {
  test.each([
    ['completa', fullRow()],
    ['mínima', minimalRow()],
  ] as Array<[string, ReminderRow]>)(
    'conserva la fila original en fila → recordatorio → fila (%s)',
    (_kind, row) => {
      expect(toReminderRow(toReminder({ ...row, warranty_end_date: '2027-05-20' }))).toEqual(row);
    },
  );

  test.each([
    ['completo', fullReminder],
    ['mínimo', minimalReminder],
  ] as Array<[string, Reminder]>)(
    'conserva el recordatorio original en recordatorio → fila → recordatorio (%s)',
    (_kind, reminder) => {
      expect(toReminder({ ...toReminderRow(reminder), warranty_end_date: '2027-05-20' })).toEqual(
        reminder,
      );
    },
  );
});
