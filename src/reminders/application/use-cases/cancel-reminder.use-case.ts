import {
  cancelReminder,
  type Reminder,
} from '../../domain/entities/reminder.entity';
import type { ReminderRepository } from '../../domain/repositories/reminder.repository';
import type { NotificationScheduler } from '../../domain/services/notification-scheduler';
import { NotFoundError } from '../../../shared/application/errors/application.errors';

/**
 * Resultado de cancelar un recordatorio (SPEC 13): la entidad y si la
 * notificación externa no pudo cancelarse.
 */
export interface CancelReminderResult {
  readonly reminder: Reminder;
  /**
   * `true` cuando el sistema rechazó la cancelación: el cambio de
   * estado se aplicó igualmente y la UI avisa que la notificación
   * podría seguir programada.
   */
  readonly notificationCancelFailed: boolean;
}

/** Dependencias de `CancelReminderUseCase`. */
export interface CancelReminderUseCaseDependencies {
  readonly reminderRepository: ReminderRepository;
  readonly notificationScheduler: NotificationScheduler;
}

/**
 * Cancela un recordatorio (SPEC 13).
 *
 * - Lanza `NotFoundError` si el recordatorio no existe; en ese caso no
 *   se ejecuta `save`.
 * - Con `notificationId` y estado `scheduled`, cancela PRIMERO la
 *   notificación externa y DESPUÉS guarda el cambio en base: los
 *   efectos externos no participan del rollback, así que el orden
 *   minimiza notificaciones huérfanas.
 * - Si la cancelación externa falla, el cambio de estado se aplica
 *   igualmente y el resultado lo informa (`notificationCancelFailed`);
 *   el error técnico no cruza a la UI sin traducirse.
 * - Aplica `cancelReminder` (inmutabilidad: copia con
 *   `status: 'cancelled'`) y guarda la entidad resultante.
 * - No añade restricciones de transición: permite cancelar un
 *   recordatorio enviado o incluso ya cancelado.
 * - Devuelve la entidad actualizada (el repositorio persiste con
 *   `save(entity): Promise<void>`, no se relee).
 */
export class CancelReminderUseCase {
  private readonly reminderRepository: ReminderRepository;
  private readonly notificationScheduler: NotificationScheduler;

  constructor({ reminderRepository, notificationScheduler }: CancelReminderUseCaseDependencies) {
    this.reminderRepository = reminderRepository;
    this.notificationScheduler = notificationScheduler;
  }

  async execute(id: string): Promise<CancelReminderResult> {
    const existing = await this.reminderRepository.findById(id);
    if (existing === null) {
      throw new NotFoundError('Reminder', id);
    }

    // Primero el efecto externo (solo si hay algo programado).
    let notificationCancelFailed = false;
    if (existing.status === 'scheduled' && existing.notificationId !== undefined) {
      try {
        await this.notificationScheduler.cancel(existing.notificationId);
      } catch {
        // El estado se aplica igualmente; la UI informa el riesgo.
        notificationCancelFailed = true;
      }
    }

    const cancelled = cancelReminder(existing);
    await this.reminderRepository.save(cancelled);
    return { reminder: cancelled, notificationCancelFailed };
  }
}
