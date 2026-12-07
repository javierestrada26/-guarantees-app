import type { ReminderRepository } from '../../../../src/reminders/domain/repositories/reminder.repository';
import { DeleteReminderUseCase } from '../../../../src/reminders/application/use-cases/delete-reminder.use-case';

const REMINDER_ID = 'reminder-offset-30';

/** Doble de `ReminderRepository`: solo importan los métodos consultados. */
function createDoubles(): {
  reminderRepository: ReminderRepository;
  findById: jest.Mock;
  deleteReminder: jest.Mock;
} {
  const findById = jest.fn();
  const deleteReminder = jest.fn().mockResolvedValue(undefined);
  const reminderRepository: ReminderRepository = {
    findById,
    findAll: jest.fn(),
    findByWarrantyId: jest.fn(),
    save: jest.fn(),
    delete: deleteReminder,
  };
  return { reminderRepository, findById, deleteReminder };
}

describe('DeleteReminderUseCase', () => {
  test('elimina directamente por id, sin consultar el recordatorio ni tocar otros puertos', async () => {
    const { reminderRepository, findById, deleteReminder } = createDoubles();
    const useCase = new DeleteReminderUseCase({ reminderRepository });

    await expect(useCase.execute(REMINDER_ID)).resolves.toBeUndefined();

    expect(deleteReminder).toHaveBeenCalledTimes(1);
    expect(deleteReminder).toHaveBeenCalledWith(REMINDER_ID);
    // Sin comprobación de existencia: el borrado es directo y sin
    // notificaciones externas (no hay más puertos en el caso de uso).
    expect(findById).not.toHaveBeenCalled();
  });

  test('es idempotente: termina sin error cuando el identificador no existe', async () => {
    const { reminderRepository, deleteReminder } = createDoubles();
    // El puerto trata el borrado de un identificador ausente como no-op.
    deleteReminder.mockResolvedValue(undefined);
    const useCase = new DeleteReminderUseCase({ reminderRepository });

    await expect(
      useCase.execute('reminder-inexistente'),
    ).resolves.toBeUndefined();

    expect(deleteReminder).toHaveBeenCalledWith('reminder-inexistente');
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { reminderRepository, deleteReminder } = createDoubles();
    const failure = new Error('fallo de escritura del almacenamiento');
    deleteReminder.mockRejectedValue(failure);
    const useCase = new DeleteReminderUseCase({ reminderRepository });

    await expect(useCase.execute(REMINDER_ID)).rejects.toBe(failure);
    expect(deleteReminder).toHaveBeenCalledTimes(1);
  });
});
