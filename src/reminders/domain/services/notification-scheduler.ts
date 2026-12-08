import type { IsoDate } from '@/shared/domain/value-objects/iso-date.vo';

/**
 * Entrada de la notificación de un recordatorio (SPEC 13). Los datos
 * crudos del dominio: el adaptador decide el copy y el formato final.
 */
export interface ReminderNotificationInput {
  /** Fecha calendario en la que debe dispararse el aviso. */
  readonly fireAt: IsoDate;
  readonly productName: string;
  readonly storeName: string | null;
  readonly warrantyEndDate: IsoDate;
}

/**
 * Puerto de servicios de dominio: programación de notificaciones
 * locales (SPEC 13).
 *
 * El dominio no conoce `expo-notifications`. El `notificationId` que
 * devuelve `schedule` es opaco —solo se persiste— y las fechas pasadas
 * nunca llegan a programarse (lo garantizan los casos de uso antes de
 * llamar al puerto).
 *
 * Cada método puede fallar: los casos de uso traducen los fallos a
 * resultados explícitos (`notificationScheduled: false`,
 * `notificationCancelFailed: true`); nunca dejan que el error técnico
 * cruce a la UI sin envolver.
 */
export interface NotificationScheduler {
  /** Consulta (y pide si hace falta) el permiso del sistema. */
  requestPermission(): Promise<boolean>;
  /** Programa la notificación y devuelve su id opaco. */
  schedule(input: ReminderNotificationInput): Promise<string>;
  /** Cancela una notificación programada por su id. */
  cancel(notificationId: string): Promise<void>;
}
