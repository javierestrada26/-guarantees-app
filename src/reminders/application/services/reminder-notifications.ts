import type { IsoDate } from '@/shared/domain/value-objects/iso-date.vo';
import { daysBetween } from '@/shared/domain/value-objects/iso-date.vo';
import type { Reminder } from '../../domain/entities/reminder.entity';
import type { ReminderRepository } from '../../domain/repositories/reminder.repository';
import type { NotificationScheduler } from '../../domain/services/notification-scheduler';
import type { ProductRepository } from '@/products/domain/repositories/product.repository';
import type { StoreRepository } from '@/stores/domain/repositories/store.repository';
import type { Warranty } from '@/warranties/domain/entities/warranty.entity';

/**
 * Resultado de planificar un recordatorio (SPEC 13): la entidad y si
 * quedó, o no, una notificación del sistema programada.
 */
export interface ScheduledReminderResult {
  readonly reminder: Reminder;
  /**
   * `false` cuando el permiso está denegado, la programación falla o
   * la fecha ya pasó: el recordatorio se guarda igual y la UI lo
   * informa sin simular un éxito inexistente.
   */
  readonly notificationScheduled: boolean;
}

/** Datos del producto/tienda que acompañan al aviso. */
export interface ReminderNotificationContext {
  readonly productName: string;
  readonly storeName: string | null;
  readonly warrantyEndDate: IsoDate;
}

/** Dependencias de `scheduleReminderNotification`. */
export interface ScheduleReminderNotificationDependencies {
  readonly notificationScheduler: NotificationScheduler;
  readonly reminderRepository: ReminderRepository;
}

/**
 * Programa la notificación de un recordatorio YA persistido (SPEC 13).
 *
 * Estrategia de compensación: la base primero, la notificación después.
 * Este paso es mejor esfuerzo —un fallo nunca revierte ni bloquea— y su
 * único efecto adicional en base es persistir el `notificationId`
 * opaco cuando la programación tiene éxito.
 */
export async function scheduleReminderNotification(
  {
    notificationScheduler,
    reminderRepository,
  }: ScheduleReminderNotificationDependencies,
  reminder: Reminder,
  context: ReminderNotificationContext,
  today: IsoDate,
): Promise<ScheduledReminderResult> {
  // Una fecha pasada nunca se programa (defensa; el plan ya la excluye).
  if (daysBetween(today, reminder.fireAt) <= 0) {
    return { reminder, notificationScheduled: false };
  }

  try {
    const notificationId = await notificationScheduler.schedule({
      fireAt: reminder.fireAt,
      productName: context.productName,
      storeName: context.storeName,
      warrantyEndDate: context.warrantyEndDate,
    });
    const withNotification: Reminder = { ...reminder, notificationId };
    await reminderRepository.save(withNotification);
    return { reminder: withNotification, notificationScheduled: true };
  } catch {
    // El recordatorio se guarda; el error técnico no cruza a la UI.
    return { reminder, notificationScheduled: false };
  }
}

/**
 * Resuelve el contexto del aviso (producto y tienda de la garantía).
 *
 * Se consulta DESPUÉS del commit de base —solo se necesita si hay algo
 * que programar— y nunca bloquea: sin producto (caso patológico de
 * integridad) no se puede componer un aviso útil, así que devuelve
 * `null` y el llamador degrada a «sin notificación».
 */
export async function resolveReminderNotificationContext({
  productRepository,
  storeRepository,
}: {
  readonly productRepository: ProductRepository;
  readonly storeRepository: StoreRepository;
}, warranty: Warranty): Promise<ReminderNotificationContext | null> {
  const product = await productRepository.findById(warranty.productId);
  if (product === null) {
    return null;
  }
  // La tienda es opcional en el dominio: sin `storeId`, el aviso se
  // compone sin ella.
  const store =
    product.storeId !== undefined
      ? await storeRepository.findById(product.storeId)
      : null;
  return {
    productName: product.name,
    storeName: store?.name ?? null,
    warrantyEndDate: warranty.endDate,
  };
}
