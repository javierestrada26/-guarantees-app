import type { Reminder } from '../../domain/entities/reminder.entity';
import type { ReminderRepository } from '../../domain/repositories/reminder.repository';

/** Dependencias de `GetReminderByIdUseCase`. */
export interface GetReminderByIdUseCaseDependencies {
  readonly reminderRepository: ReminderRepository;
}

/**
 * Consulta el recordatorio con el identificador indicado.
 *
 * La ausencia es un estado normal de una consulta: se representa con
 * `null`, no con `NotFoundError` (ese error es de los comandos, que no
 * pueden continuar sin su entidad). Devuelve directamente el resultado del
 * repositorio, sin validaciones adicionales.
 */
export class GetReminderByIdUseCase {
  private readonly reminderRepository: ReminderRepository;

  constructor({ reminderRepository }: GetReminderByIdUseCaseDependencies) {
    this.reminderRepository = reminderRepository;
  }

  async execute(id: string): Promise<Reminder | null> {
    return this.reminderRepository.findById(id);
  }
}
