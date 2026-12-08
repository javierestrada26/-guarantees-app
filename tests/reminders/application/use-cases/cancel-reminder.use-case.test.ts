import {
  cancelReminder,
  type Reminder,
} from '../../../../src/reminders/domain/entities/reminder.entity';
import type { ReminderRepository } from '../../../../src/reminders/domain/repositories/reminder.repository';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import { CancelReminderUseCase } from '../../../../src/reminders/application/use-cases/cancel-reminder.use-case';
import { FakeNotificationScheduler } from '../../../helpers/fake-persistence';

const REMINDER_ID = 'reminder-offset-30';

/** Recordatorio en el estado indicado, como lo rehidrataría el repositorio. */
function reminderWithStatus(status: Reminder['status']): Reminder {
  return {
    id: REMINDER_ID,
    warrantyId: 'warranty-fabricante-taladro',
    offsetDays: 30,
    fireAt: '2027-10-21',
    notificationId: status === 'sent' ? 'notification-114529' : undefined,
    status,
    createdAt: '2026-11-20',
  };
}

/** Recordatorio programado con notificación asociada (SPEC 13). */
function scheduledWithNotification(): Reminder {
  return { ...reminderWithStatus('scheduled'), notificationId: 'notification-30d' };
}

/** Dobles de `ReminderRepository`: solo importan los métodos consultados. */
function createDoubles(): {
  reminderRepository: ReminderRepository;
  findById: jest.Mock;
  save: jest.Mock;
} {
  const findById = jest.fn();
  const save = jest.fn().mockResolvedValue(undefined);
  const reminderRepository: ReminderRepository = {
    findById,
    findAll: jest.fn(),
    findByWarrantyId: jest.fn(),
    save,
    delete: jest.fn(),
  };
  return { reminderRepository, findById, save };
}

describe('CancelReminderUseCase', () => {
  test('cancela el recordatorio programado, guarda y devuelve la entidad resultante', async () => {
    const { reminderRepository, findById, save } = createDoubles();
    findById.mockResolvedValue(reminderWithStatus('scheduled'));
    const scheduler = new FakeNotificationScheduler();
    const useCase = new CancelReminderUseCase({ reminderRepository, notificationScheduler: scheduler });

    const result = await useCase.execute(REMINDER_ID);

    const expected = cancelReminder(reminderWithStatus('scheduled'));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
    expect(result.reminder).toEqual(expected);
    expect(result.reminder.status).toBe('cancelled');
    // Sin notificationId no hay nada externo que cancelar.
    expect(result.notificationCancelFailed).toBe(false);
    expect(scheduler.cancelledIds).toEqual([]);
    // El resto de la entidad queda intacto.
    expect(result.reminder.offsetDays).toBe(30);
    expect(result.reminder.fireAt).toBe('2027-10-21');
    expect(result.reminder.createdAt).toBe('2026-11-20');
  });

  test('cancela PRIMERO la notificación asociada y DESPUÉS guarda el cambio', async () => {
    const { reminderRepository, findById, save } = createDoubles();
    findById.mockResolvedValue(scheduledWithNotification());
    const scheduler = new FakeNotificationScheduler();
    const order: string[] = [];
    scheduler.cancel = async (id: string) => {
      order.push(`scheduler.cancel:${id}`);
    };
    save.mockImplementation(async () => {
      order.push('reminder.save');
    });
    const useCase = new CancelReminderUseCase({ reminderRepository, notificationScheduler: scheduler });

    const result = await useCase.execute(REMINDER_ID);

    expect(order).toEqual(['scheduler.cancel:notification-30d', 'reminder.save']);
    expect(result.reminder.status).toBe('cancelled');
    expect(result.notificationCancelFailed).toBe(false);
  });

  test('una cancelación externa fallida aplica el cambio de estado e informa el riesgo', async () => {
    const { reminderRepository, findById, save } = createDoubles();
    findById.mockResolvedValue(scheduledWithNotification());
    const scheduler = new FakeNotificationScheduler();
    scheduler.failCancelling = true;
    const useCase = new CancelReminderUseCase({ reminderRepository, notificationScheduler: scheduler });

    const result = await useCase.execute(REMINDER_ID);

    // El estado se aplica igualmente...
    expect(result.reminder.status).toBe('cancelled');
    expect(save).toHaveBeenCalledTimes(1);
    // ...y el resultado avisa que la notificación podría seguir activa.
    expect(result.notificationCancelFailed).toBe(true);
    expect(scheduler.cancelledIds).toEqual(['notification-30d']);
  });

  test('lanza NotFoundError y no guarda cuando el recordatorio no existe', async () => {
    const { reminderRepository, findById, save } = createDoubles();
    findById.mockResolvedValue(null);
    const useCase = new CancelReminderUseCase({
      reminderRepository,
      notificationScheduler: new FakeNotificationScheduler(),
    });

    let thrown: unknown;
    try {
      await useCase.execute(REMINDER_ID);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Reminder');
    expect((thrown as NotFoundError).id).toBe(REMINDER_ID);
    expect(save).not.toHaveBeenCalled();
  });

  test('permite cancelar un recordatorio enviado: sin restricciones de transición', async () => {
    const { reminderRepository, findById, save } = createDoubles();
    findById.mockResolvedValue(reminderWithStatus('sent'));
    const scheduler = new FakeNotificationScheduler();
    const useCase = new CancelReminderUseCase({ reminderRepository, notificationScheduler: scheduler });

    const result = await useCase.execute(REMINDER_ID);

    expect(result.reminder.status).toBe('cancelled');
    // El notificationId asignado se conserva.
    expect(result.reminder.notificationId).toBe('notification-114529');
    expect(save).toHaveBeenCalledTimes(1);
    // Ya enviado: no hay notificación programada que cancelar.
    expect(scheduler.cancelledIds).toEqual([]);
  });

  test('permite cancelar un recordatorio ya cancelado', async () => {
    const { reminderRepository, findById, save } = createDoubles();
    findById.mockResolvedValue(reminderWithStatus('cancelled'));
    const scheduler = new FakeNotificationScheduler();
    const useCase = new CancelReminderUseCase({ reminderRepository, notificationScheduler: scheduler });

    const result = await useCase.execute(REMINDER_ID);

    expect(result.reminder.status).toBe('cancelled');
    expect(save).toHaveBeenCalledTimes(1);
    expect(result.notificationCancelFailed).toBe(false);
  });

  test('propaga sin envolver el error del repositorio al guardar', async () => {
    const { reminderRepository, findById, save } = createDoubles();
    findById.mockResolvedValue(reminderWithStatus('scheduled'));
    const failure = new Error('fallo de escritura del almacenamiento');
    save.mockRejectedValue(failure);
    const useCase = new CancelReminderUseCase({
      reminderRepository,
      notificationScheduler: new FakeNotificationScheduler(),
    });

    await expect(useCase.execute(REMINDER_ID)).rejects.toBe(failure);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
