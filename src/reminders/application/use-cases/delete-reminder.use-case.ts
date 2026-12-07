import type { ReminderRepository } from '../../domain/repositories/reminder.repository';

/**
 * Elimina un recordatorio.
 *
 * - Ejecuta directamente `ReminderRepository.delete(id)`, sin comprobación
 *   previa de existencia: el borrado de un identificador ausente es un
 *   no-op para el puerto (idempotente), no un error.
 * - No cancela notificaciones externas ya programadas: esa gestión
 *   pertenece a una spec futura junto con `NotificationScheduler`.
 * - Los errores del puerto se propagan sin envolver.
 */
/** Dependencias de `DeleteReminderUseCase`. */
export interface DeleteReminderUseCaseDependencies {
  readonly reminderRepository: ReminderRepository;
}

export class DeleteReminderUseCase {
  private readonly reminderRepository: ReminderRepository;

  constructor({ reminderRepository }: DeleteReminderUseCaseDependencies) {
    this.reminderRepository = reminderRepository;
  }

  async execute(id: string): Promise<void> {
    await this.reminderRepository.delete(id);
  }
}
