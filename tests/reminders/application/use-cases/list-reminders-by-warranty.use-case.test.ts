import type { Reminder } from '../../../../src/reminders/domain/entities/reminder.entity';
import type { ReminderRepository } from '../../../../src/reminders/domain/repositories/reminder.repository';
import { ListRemindersByWarrantyUseCase } from '../../../../src/reminders/application/use-cases/list-reminders-by-warranty.use-case';

/** Recordatorio de la garantía consultada. */
function warrantyReminder(): Reminder {
  return {
    id: 'reminder-offset-30',
    warrantyId: 'warranty-fabricante-taladro',
    offsetDays: 30,
    fireAt: '2027-10-21',
    status: 'scheduled',
    createdAt: '2026-11-20',
  };
}

/** Doble de `ReminderRepository`: solo importa el método consultado. */
function createReminderRepositoryDouble(): {
  repository: ReminderRepository;
  findByWarrantyId: jest.Mock;
} {
  const findByWarrantyId = jest.fn();
  const repository: ReminderRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByWarrantyId,
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findByWarrantyId };
}

describe('ListRemindersByWarrantyUseCase', () => {
  test('devuelve los recordatorios de la garantía directamente del repositorio', async () => {
    const { repository, findByWarrantyId } = createReminderRepositoryDouble();
    const reminders = [warrantyReminder()];
    findByWarrantyId.mockResolvedValue(reminders);
    const useCase = new ListRemindersByWarrantyUseCase({ reminderRepository: repository });

    const result = await useCase.execute('warranty-fabricante-taladro');

    expect(findByWarrantyId).toHaveBeenCalledTimes(1);
    expect(findByWarrantyId).toHaveBeenCalledWith('warranty-fabricante-taladro');
    expect(result).toEqual(reminders);
  });

  test('devuelve el array vacío sin comprobar si la garantía existe', async () => {
    const { repository, findByWarrantyId } = createReminderRepositoryDouble();
    findByWarrantyId.mockResolvedValue([]);
    const useCase = new ListRemindersByWarrantyUseCase({ reminderRepository: repository });

    await expect(
      useCase.execute('warranty-inexistente'),
    ).resolves.toEqual([]);
    expect(findByWarrantyId).toHaveBeenCalledWith('warranty-inexistente');
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findByWarrantyId } = createReminderRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findByWarrantyId.mockRejectedValue(failure);
    const useCase = new ListRemindersByWarrantyUseCase({ reminderRepository: repository });

    await expect(useCase.execute('cualquier-id')).rejects.toBe(failure);
  });
});
