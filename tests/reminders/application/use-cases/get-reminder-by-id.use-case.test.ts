import type { Reminder } from '../../../../src/reminders/domain/entities/reminder.entity';
import type { ReminderRepository } from '../../../../src/reminders/domain/repositories/reminder.repository';
import { GetReminderByIdUseCase } from '../../../../src/reminders/application/use-cases/get-reminder-by-id.use-case';

/** Recordatorio válido, como lo rehidrataría el repositorio. */
function existingReminder(): Reminder {
  return {
    id: 'reminder-offset-30',
    warrantyId: 'warranty-fabricante-taladro',
    offsetDays: 30,
    fireAt: '2027-10-21',
    status: 'scheduled',
    createdAt: '2026-11-20',
  };
}

/** Doble de `ReminderRepository`: solo importan los métodos consultados. */
function createReminderRepositoryDouble(): {
  repository: ReminderRepository;
  findById: jest.Mock;
} {
  const findById = jest.fn();
  const repository: ReminderRepository = {
    findById,
    findAll: jest.fn(),
    findByWarrantyId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findById };
}

describe('GetReminderByIdUseCase', () => {
  test('devuelve el recordatorio encontrado por el repositorio', async () => {
    const { repository, findById } = createReminderRepositoryDouble();
    const reminder = existingReminder();
    findById.mockResolvedValue(reminder);
    const useCase = new GetReminderByIdUseCase({ reminderRepository: repository });

    const found = await useCase.execute('reminder-offset-30');

    expect(findById).toHaveBeenCalledTimes(1);
    expect(findById).toHaveBeenCalledWith('reminder-offset-30');
    expect(found).toEqual(reminder);
  });

  test('devuelve null cuando el recordatorio no existe', async () => {
    const { repository, findById } = createReminderRepositoryDouble();
    findById.mockResolvedValue(null);
    const useCase = new GetReminderByIdUseCase({ reminderRepository: repository });

    await expect(useCase.execute('reminder-inexistente')).resolves.toBeNull();
    expect(findById).toHaveBeenCalledWith('reminder-inexistente');
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findById } = createReminderRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findById.mockRejectedValue(failure);
    const useCase = new GetReminderByIdUseCase({ reminderRepository: repository });

    await expect(useCase.execute('cualquier-id')).rejects.toBe(failure);
  });
});
