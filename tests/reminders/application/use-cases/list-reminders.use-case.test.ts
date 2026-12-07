import type { Reminder } from '../../../../src/reminders/domain/entities/reminder.entity';
import type { ReminderRepository } from '../../../../src/reminders/domain/repositories/reminder.repository';
import { ListRemindersUseCase } from '../../../../src/reminders/application/use-cases/list-reminders.use-case';

/** Recordatorio pendiente de disparo. */
function scheduledReminder(): Reminder {
  return {
    id: 'reminder-offset-30',
    warrantyId: 'warranty-fabricante-taladro',
    offsetDays: 30,
    fireAt: '2027-10-21',
    status: 'scheduled',
    createdAt: '2026-11-20',
  };
}

/** Recordatorio ya enviado, con notificación asignada. */
function sentReminder(): Reminder {
  return {
    id: 'reminder-offset-7',
    warrantyId: 'warranty-fabricante-taladro',
    offsetDays: 7,
    fireAt: '2027-11-13',
    notificationId: 'notification-114529',
    status: 'sent',
    createdAt: '2026-11-20',
  };
}

/** Recordatorio cancelado de otra garantía. */
function cancelledReminder(): Reminder {
  return {
    id: 'reminder-offset-90',
    warrantyId: 'warranty-tienda-taladro',
    offsetDays: 90,
    fireAt: '2027-08-22',
    status: 'cancelled',
    createdAt: '2026-11-15',
  };
}

/** Doble de `ReminderRepository`: solo importa el método consultado. */
function createReminderRepositoryDouble(): {
  repository: ReminderRepository;
  findAll: jest.Mock;
} {
  const findAll = jest.fn();
  const repository: ReminderRepository = {
    findById: jest.fn(),
    findAll,
    findByWarrantyId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findAll };
}

describe('ListRemindersUseCase', () => {
  test('devuelve todos los recordatorios directamente del repositorio', async () => {
    const { repository, findAll } = createReminderRepositoryDouble();
    const reminders = [
      scheduledReminder(),
      sentReminder(),
      cancelledReminder(),
    ];
    findAll.mockResolvedValue(reminders);
    const useCase = new ListRemindersUseCase({ reminderRepository: repository });

    const result = await useCase.execute();

    expect(findAll).toHaveBeenCalledTimes(1);
    expect(result).toEqual(reminders);
  });

  test('devuelve el array vacío cuando no hay recordatorios', async () => {
    const { repository, findAll } = createReminderRepositoryDouble();
    findAll.mockResolvedValue([]);
    const useCase = new ListRemindersUseCase({ reminderRepository: repository });

    await expect(useCase.execute()).resolves.toEqual([]);
    expect(findAll).toHaveBeenCalledTimes(1);
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findAll } = createReminderRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findAll.mockRejectedValue(failure);
    const useCase = new ListRemindersUseCase({ reminderRepository: repository });

    await expect(useCase.execute()).rejects.toBe(failure);
  });
});
