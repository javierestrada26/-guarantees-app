import type { Reminder } from '../../domain/entities/reminder.entity';
import type { ReminderRepository } from '../../domain/repositories/reminder.repository';

/** Dependencias de `ListRemindersUseCase`. */
export interface ListRemindersUseCaseDependencies {
  readonly reminderRepository: ReminderRepository;
}

/**
 * Lista todos los recordatorios.
 *
 * Devuelve el resultado del repositorio tal cual: no añade ordenamiento,
 * filtros ni paginación (fuera del alcance de esta spec).
 */
export class ListRemindersUseCase {
  private readonly reminderRepository: ReminderRepository;

  constructor({ reminderRepository }: ListRemindersUseCaseDependencies) {
    this.reminderRepository = reminderRepository;
  }

  async execute(): Promise<readonly Reminder[]> {
    return this.reminderRepository.findAll();
  }
}
