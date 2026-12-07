import {
  markReminderAsSent,
  type Reminder,
} from '../../../../src/reminders/domain/entities/reminder.entity';
import type { ReminderRepository } from '../../../../src/reminders/domain/repositories/reminder.repository';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import { MarkReminderAsSentUseCase } from '../../../../src/reminders/application/use-cases/mark-reminder-as-sent.use-case';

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

describe('MarkReminderAsSentUseCase', () => {
  test('marca como enviado el recordatorio programado, guarda y devuelve la entidad resultante', async () => {
    const { reminderRepository, findById, save } = createDoubles();
    findById.mockResolvedValue(reminderWithStatus('scheduled'));
    const useCase = new MarkReminderAsSentUseCase({ reminderRepository });

    const sent = await useCase.execute(REMINDER_ID);

    const expected = markReminderAsSent(reminderWithStatus('scheduled'));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
    expect(sent).toEqual(expected);
    expect(sent.status).toBe('sent');
    // El resto de la entidad queda intacto.
    expect(sent.offsetDays).toBe(30);
    expect(sent.fireAt).toBe('2027-10-21');
    expect(sent.createdAt).toBe('2026-11-20');
  });

  test('lanza NotFoundError y no guarda cuando el recordatorio no existe', async () => {
    const { reminderRepository, findById, save } = createDoubles();
    findById.mockResolvedValue(null);
    const useCase = new MarkReminderAsSentUseCase({ reminderRepository });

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

  test('permite marcar como enviado un recordatorio cancelado: sin restricciones de transición', async () => {
    const { reminderRepository, findById, save } = createDoubles();
    findById.mockResolvedValue(reminderWithStatus('cancelled'));
    const useCase = new MarkReminderAsSentUseCase({ reminderRepository });

    const sent = await useCase.execute(REMINDER_ID);

    expect(sent.status).toBe('sent');
    expect(save).toHaveBeenCalledTimes(1);
  });

  test('permite marcar como enviado un recordatorio ya enviado', async () => {
    const { reminderRepository, findById, save } = createDoubles();
    findById.mockResolvedValue(reminderWithStatus('sent'));
    const useCase = new MarkReminderAsSentUseCase({ reminderRepository });

    const sent = await useCase.execute(REMINDER_ID);

    expect(sent.status).toBe('sent');
    expect(sent.notificationId).toBe('notification-114529');
    expect(save).toHaveBeenCalledTimes(1);
  });

  test('propaga sin envolver el error del repositorio al guardar', async () => {
    const { reminderRepository, findById, save } = createDoubles();
    findById.mockResolvedValue(reminderWithStatus('scheduled'));
    const failure = new Error('fallo de escritura del almacenamiento');
    save.mockRejectedValue(failure);
    const useCase = new MarkReminderAsSentUseCase({ reminderRepository });

    await expect(useCase.execute(REMINDER_ID)).rejects.toBe(failure);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
