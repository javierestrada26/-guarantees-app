import {
  markReminderAsSent,
  type Reminder,
} from '../../domain/entities/reminder.entity';
import type { ReminderRepository } from '../../domain/repositories/reminder.repository';
import { NotFoundError } from '../../../shared/application/errors/application.errors';

/**
 * Marca un recordatorio como enviado.
 *
 * - Lanza `NotFoundError` si el recordatorio no existe; en ese caso no se
 *   ejecuta `save`.
 * - Aplica `markReminderAsSent` (inmutabilidad: devuelve una copia con
 *   `status: 'sent'`) y guarda la entidad resultante.
 * - No añade restricciones de transición: permite marcar como enviado un
 *   recordatorio cancelado o incluso ya enviado.
 * - Devuelve la entidad actualizada (el repositorio persiste con
 *   `save(entity): Promise<void>`, no se relee).
 */
/** Dependencias de `MarkReminderAsSentUseCase`. */
export interface MarkReminderAsSentUseCaseDependencies {
  readonly reminderRepository: ReminderRepository;
}

export class MarkReminderAsSentUseCase {
  private readonly reminderRepository: ReminderRepository;

  constructor({
    reminderRepository,
  }: MarkReminderAsSentUseCaseDependencies) {
    this.reminderRepository = reminderRepository;
  }

  async execute(id: string): Promise<Reminder> {
    const existing = await this.reminderRepository.findById(id);
    if (existing === null) {
      throw new NotFoundError('Reminder', id);
    }

    const sent = markReminderAsSent(existing);
    await this.reminderRepository.save(sent);
    return sent;
  }
}
