import {
  createReminder,
  type Reminder,
} from '../../domain/entities/reminder.entity';
import type { ReminderRepository } from '../../domain/repositories/reminder.repository';
import type { WarrantyRepository } from '../../../warranties/domain/repositories/warranty.repository';
import type { ProductRepository } from '../../../products/domain/repositories/product.repository';
import type { StoreRepository } from '../../../stores/domain/repositories/store.repository';
import type { NotificationScheduler } from '../../domain/services/notification-scheduler';
import { CancelReminderUseCase, type CancelReminderResult } from './cancel-reminder.use-case';
import {
  resolveReminderNotificationContext,
  scheduleReminderNotification,
} from '../services/reminder-notifications';
import type { Clock } from '../../../shared/domain/services/clock';
import {
  ConflictError,
  NotFoundError,
} from '../../../shared/application/errors/application.errors';

/** Datos del interruptor de un aviso (SPEC 11). */
export interface SetReminderEnabledInput {
  readonly reminderId: string;
  readonly enabled: boolean;
}

/**
 * Resultado del interruptor (SPEC 13): la entidad y el estado de su
 * notificación del sistema.
 */
export interface SetReminderEnabledResult {
  readonly reminder: Reminder;
  /** Reactivar con notificación programada (`false` si se degradó). */
  readonly notificationScheduled: boolean;
  /** Desactivar con cancelación externa fallida: podría seguir sonando. */
  readonly notificationCancelFailed: boolean;
}

/**
 * Activa o desactiva el aviso de una garantía (SPEC 11, notificaciones
 * en SPEC 13).
 *
 * Reglas:
 * - Lanza `NotFoundError` si el recordatorio no existe.
 * - Desactiva con `CancelReminderUseCase` (notificación primero, base
 *   después) y propaga su resultado (`notificationCancelFailed`).
 * - Reactiva construyendo un recordatorio VÁLIDO con la factoría del
 *   dominio: recalcula `fireAt` como `Warranty.endDate - offsetDays` y
 *   conserva la identidad de la fila (mismo id).
 * - Solo reactiva si `fireAt > today`: una fecha pasada lanza
 *   `ConflictError` («Esa fecha ya pasó.»). Una fecha pasada nunca se
 *   programa.
 * - Reactivar una fila ya `scheduled` es idempotente: la devuelve tal
 *   cual (con su notificación previa, si la tenía).
 * - Tras el commit de base, la reactivación programa la notificación
 *   (mejor esfuerzo): permiso denegado o fallo →
 *   `notificationScheduled: false`; el recordatorio ya quedó guardado.
 * - Un fallo de la operación interrumpe y llega al llamador sin
 *   envolver; los fallos de notificación NUNCA: van en el resultado.
 */
/** Dependencias de `SetReminderEnabledUseCase`. */
export interface SetReminderEnabledUseCaseDependencies {
  readonly reminderRepository: ReminderRepository;
  readonly warrantyRepository: WarrantyRepository;
  readonly productRepository: ProductRepository;
  readonly storeRepository: StoreRepository;
  readonly notificationScheduler: NotificationScheduler;
  /** Contrato estructural: cualquier doble con `execute` sirve en pruebas. */
  readonly cancelReminder: Pick<CancelReminderUseCase, 'execute'>;
  readonly clock: Clock;
}

export class SetReminderEnabledUseCase {
  private readonly reminderRepository: ReminderRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly productRepository: ProductRepository;
  private readonly storeRepository: StoreRepository;
  private readonly notificationScheduler: NotificationScheduler;
  private readonly cancelReminder: Pick<CancelReminderUseCase, 'execute'>;
  private readonly clock: Clock;

  constructor({
    reminderRepository,
    warrantyRepository,
    productRepository,
    storeRepository,
    notificationScheduler,
    cancelReminder,
    clock,
  }: SetReminderEnabledUseCaseDependencies) {
    this.reminderRepository = reminderRepository;
    this.warrantyRepository = warrantyRepository;
    this.productRepository = productRepository;
    this.storeRepository = storeRepository;
    this.notificationScheduler = notificationScheduler;
    this.cancelReminder = cancelReminder;
    this.clock = clock;
  }

  async execute(input: SetReminderEnabledInput): Promise<SetReminderEnabledResult> {
    const reminder = await this.reminderRepository.findById(input.reminderId);
    if (reminder === null) {
      throw new NotFoundError('Reminder', input.reminderId);
    }

    if (!input.enabled) {
      // Desactiva con el caso de uso existente (notificación → base).
      const cancelled: CancelReminderResult = await this.cancelReminder.execute(
        input.reminderId,
      );
      return {
        reminder: cancelled.reminder,
        notificationScheduled: false,
        notificationCancelFailed: cancelled.notificationCancelFailed,
      };
    }

    // Ya programado: idempotente (con su notificación previa, si la hay).
    if (reminder.status === 'scheduled') {
      return {
        reminder,
        notificationScheduled: reminder.notificationId !== undefined,
        notificationCancelFailed: false,
      };
    }

    const warranty = await this.warrantyRepository.findById(reminder.warrantyId);
    if (warranty === null) {
      throw new NotFoundError('Warranty', reminder.warrantyId);
    }

    // Reactiva creando un recordatorio válido (fireAt recalculado).
    const reactivated = createReminder(
      {
        id: reminder.id,
        warrantyId: reminder.warrantyId,
        offsetDays: reminder.offsetDays,
        status: 'scheduled',
        createdAt: reminder.createdAt,
      },
      warranty.endDate,
    );

    const today = this.clock.today();
    if (reactivated.fireAt <= today) {
      throw new ConflictError('Esa fecha ya pasó.');
    }

    await this.reminderRepository.save(reactivated);

    // Notificación después de la base (mejor esfuerzo).
    let permissionGranted = false;
    try {
      permissionGranted = await this.notificationScheduler.requestPermission();
    } catch {
      permissionGranted = false;
    }
    if (!permissionGranted) {
      return {
        reminder: reactivated,
        notificationScheduled: false,
        notificationCancelFailed: false,
      };
    }

    const context = await resolveReminderNotificationContext(
      {
        productRepository: this.productRepository,
        storeRepository: this.storeRepository,
      },
      warranty,
    );
    if (context === null) {
      return {
        reminder: reactivated,
        notificationScheduled: false,
        notificationCancelFailed: false,
      };
    }

    const scheduled = await scheduleReminderNotification(
      {
        notificationScheduler: this.notificationScheduler,
        reminderRepository: this.reminderRepository,
      },
      reactivated,
      context,
      today,
    );
    return {
      reminder: scheduled.reminder,
      notificationScheduled: scheduled.notificationScheduled,
      notificationCancelFailed: false,
    };
  }
}
