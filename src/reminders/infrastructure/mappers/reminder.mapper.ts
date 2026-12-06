import {
  createReminder,
  type Reminder,
  type ReminderStatus,
} from '../../domain/entities/reminder.entity';

/**
 * Fila de la tabla `reminders` tal como se almacena en SQLite.
 *
 * Las columnas usan `snake_case`; el dominio conserva su `camelCase`.
 * Los opcionales del dominio se persisten como `NULL` y las fechas como
 * `TEXT` `YYYY-MM-DD` sin cambiar su formato.
 *
 * `fire_at` es una columna derivada (`subtractDays(warranty_end_date,
 * offset_days)`): se persiste para consulta, pero nunca es la fuente de
 * verdad en runtime — `toReminder` la recalcula mediante
 * `createReminder`.
 */
export interface ReminderRow {
  readonly id: string;
  readonly warranty_id: string;
  readonly offset_days: number;
  readonly fire_at: string;
  readonly notification_id: string | null;
  readonly status: ReminderStatus;
  readonly created_at: string;
}

/**
 * Fila de las lecturas del repositorio: `ReminderRow` más el fin de
 * garantía unido mediante `INNER JOIN`
 * (`warranties.end_date AS warranty_end_date`).
 *
 * `createReminder` la necesita para recalcular `fireAt` desde el fin de
 * la garantía asociada y no desde la columna almacenada.
 */
export interface ReminderQueryRow extends ReminderRow {
  readonly warranty_end_date: string;
}

/**
 * Convierte una fila de lectura de `reminders` en una entidad de
 * dominio.
 *
 * La rehidratación pasa por `createReminder` con el fin de garantía
 * unido: valida las invariantes en runtime (los tipos de TypeScript no
 * validan datos persistidos) y RECALCULA `fireAt` a partir de
 * `warranty_end_date` y `offset_days`, ignorando la columna almacenada.
 * Si la fila está corrupta, el `DomainValidationError` de la factoría se
 * propaga sin envolver.
 */
export function toReminder(row: ReminderQueryRow): Reminder {
  return createReminder(
    {
      id: row.id,
      warrantyId: row.warranty_id,
      offsetDays: row.offset_days,
      notificationId: row.notification_id ?? undefined,
      status: row.status,
      createdAt: row.created_at,
    },
    row.warranty_end_date,
  );
}

/**
 * Convierte una entidad de dominio en una fila de `reminders`.
 *
 * El `notificationId` ausente produce `NULL`; `fireAt` se persiste tal
 * cual la calcula el dominio (columna derivada disponible para
 * consultas).
 */
export function toReminderRow(reminder: Reminder): ReminderRow {
  return {
    id: reminder.id,
    warranty_id: reminder.warrantyId,
    offset_days: reminder.offsetDays,
    fire_at: reminder.fireAt,
    notification_id: reminder.notificationId ?? null,
    status: reminder.status,
    created_at: reminder.createdAt,
  };
}
