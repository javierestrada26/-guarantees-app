import {
  cancelReminder,
  type Reminder,
} from '../../domain/entities/reminder.entity';
import type { ReminderRepository } from '../../domain/repositories/reminder.repository';
import { NotFoundError } from '../../../shared/application/errors/application.errors';

/**
 * Cancela un recordatorio.
 *
 * - Lanza `NotFoundError` si el recordatorio no existe; en ese caso no se
 *   ejecuta `save`.
 * - Aplica `cancelReminder` (inmutabilidad: devuelve una copia con
 *   `status: 'cancelled'`) y guarda la entidad resultante.
 * - No añade restricciones de transición: permite cancelar un recordatorio
 *   enviado o incluso ya cancelado.
 * - La cancelación de la notificación externa programada es
 *   responsabilidad de una spec futura junto con `NotificationScheduler`.
 * - Devuelve la entidad actualizada (el repositorio persiste con
 *   `save(entity): Promise<void>`, no se relee).
 */
/** Dependencias de `CancelReminderUseCase`. */
export interface CancelReminderUseCaseDependencies {
  readonly reminderRepository: ReminderRepository;
}

export class CancelReminderUseCase {
  private readonly reminderRepository: ReminderRepository;

  constructor({ reminderRepository }: CancelReminderUseCaseDependencies) {
    this.reminderRepository = reminderRepository;
  }

  async execute(id: string): Promise<Reminder> {
    const existing = await this.reminderRepository.findById(id);
    if (existing === null) {
      throw new NotFoundError('Reminder', id);
    }

    const cancelled = cancelReminder(existing);
    await this.reminderRepository.save(cancelled);
    return cancelled;
  }
}
