import { DomainValidationError } from '../../../shared/domain/errors/domain.errors';
import {
  daysBetween,
  subtractDays,
  type IsoDate,
} from '../../../shared/domain/value-objects/iso-date.vo';

export type ReminderStatus = 'scheduled' | 'sent' | 'cancelled';

export interface Reminder {
  readonly id: string;
  readonly warrantyId: string;
  readonly offsetDays: number;
  /** Calculado: Warranty.endDate - offsetDays. */
  readonly fireAt: IsoDate;
  readonly notificationId?: string;
  readonly status: ReminderStatus;
  readonly createdAt: IsoDate;
}

/**
 * Datos para crear un recordatorio. Excluye `fireAt` porque es derivado:
 * lo calcula la factoría a partir del fin de la garantía y el offset.
 */
export type ReminderInput = Omit<Reminder, 'fireAt'>;

/**
 * Recordatorio planificado, aún sin `id` ni `notificationId`: el caso de uso
 * los asignará con los puertos `IdGenerator` y `NotificationScheduler`
 * (dependencias de specs futuras, fuera de este módulo).
 */
export interface PlannedReminder {
  readonly warrantyId: string;
  readonly offsetDays: number;
  readonly fireAt: IsoDate;
  readonly status: 'scheduled';
  readonly createdAt: IsoDate;
}

/** Entrada de `buildWarrantyRemindersPlan`. */
export interface WarrantyRemindersPlanInput {
  readonly warrantyId: string;
  readonly warrantyEndDate: IsoDate;
  readonly reminderOffsetsDays: readonly number[];
  readonly today: IsoDate;
  readonly createdAt: IsoDate;
}

/**
 * Valida el offset de un recordatorio: entero estrictamente positivo. Un
 * recordatorio nunca puede dispararse en la fecha de fin de la garantía ni
 * después de ella.
 */
function assertValidOffsetDays(offsetDays: number): void {
  if (!Number.isInteger(offsetDays) || offsetDays <= 0) {
    throw new DomainValidationError(
      `'offsetDays' debe ser un entero positivo, se recibió ${offsetDays}.`,
      'offsetDays',
    );
  }
}

/**
 * Fecha de disparo del recordatorio: `subtractDays(warrantyEndDate, offsetDays)`.
 */
export function calculateReminderFireAt(
  warrantyEndDate: IsoDate,
  offsetDays: number,
): IsoDate {
  return subtractDays(warrantyEndDate, offsetDays);
}

/**
 * Factoría de `Reminder`. Valida `offsetDays` como entero positivo y calcula
 * `fireAt` automáticamente a partir de `warrantyEndDate` (fecha de fin de la
 * garantía asociada).
 */
export function createReminder(
  reminder: ReminderInput,
  warrantyEndDate: IsoDate,
): Reminder {
  assertValidOffsetDays(reminder.offsetDays);
  return {
    ...reminder,
    fireAt: calculateReminderFireAt(warrantyEndDate, reminder.offsetDays),
  };
}

/**
 * Marca el recordatorio como cancelado (inmutabilidad: devuelve una copia).
 */
export function cancelReminder(reminder: Reminder): Reminder {
  return { ...reminder, status: 'cancelled' };
}

/**
 * Marca el recordatorio como enviado (inmutabilidad: devuelve una copia).
 */
export function markReminderAsSent(reminder: Reminder): Reminder {
  return { ...reminder, status: 'sent' };
}

/**
 * Helper puro: calcula el plan de recordatorios de una garantía para los
 * offsets indicados, OMITIENDO aquellos con `fireAt <= today` (ya vencidos
 * respecto a hoy).
 *
 * Los offsets deben ser enteros positivos (misma invariante que
 * `createReminder`); el plan conserva el orden de `reminderOffsetsDays`.
 */
export function buildWarrantyRemindersPlan(
  input: WarrantyRemindersPlanInput,
): readonly PlannedReminder[] {
  const plan: PlannedReminder[] = [];

  for (const offsetDays of input.reminderOffsetsDays) {
    assertValidOffsetDays(offsetDays);

    const fireAt = calculateReminderFireAt(input.warrantyEndDate, offsetDays);
    // `daysBetween(today, fireAt) <= 0` equivale a `fireAt <= today`.
    if (daysBetween(input.today, fireAt) <= 0) {
      continue;
    }

    plan.push({
      warrantyId: input.warrantyId,
      offsetDays,
      fireAt,
      status: 'scheduled',
      createdAt: input.createdAt,
    });
  }

  return plan;
}
