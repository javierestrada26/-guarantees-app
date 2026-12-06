import type { SQLiteDatabase } from 'expo-sqlite';
import type { Reminder } from '../../domain/entities/reminder.entity';
import type { ReminderRepository } from '../../domain/repositories/reminder.repository';
import {
  toReminder,
  toReminderRow,
  type ReminderQueryRow,
} from '../mappers/reminder.mapper';

const SELECT_BY_ID = `
SELECT reminders.*, warranties.end_date AS warranty_end_date
FROM reminders
INNER JOIN warranties ON reminders.warranty_id = warranties.id
WHERE reminders.id = ?;
`;

const SELECT_ALL = `
SELECT reminders.*, warranties.end_date AS warranty_end_date
FROM reminders
INNER JOIN warranties ON reminders.warranty_id = warranties.id;
`;

const SELECT_BY_WARRANTY_ID = `
SELECT reminders.*, warranties.end_date AS warranty_end_date
FROM reminders
INNER JOIN warranties ON reminders.warranty_id = warranties.id
WHERE reminders.warranty_id = ?;
`;

/**
 * Upsert por conflicto de `id`. La rama `DO UPDATE` renueva solamente
 * los campos mutables que el dominio ofrece hoy (`notification_id`,
 * asignado al programar la notificación, y `status`): una fila
 * existente conserva su `warranty_id`, su `offset_days`, su `fire_at`
 * (derivada) y su fecha de creación (`created_at`).
 */
const UPSERT_REMINDER = `
INSERT INTO reminders (id, warranty_id, offset_days, fire_at, notification_id, status, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  notification_id = excluded.notification_id,
  status = excluded.status;
`;

const DELETE_BY_ID = 'DELETE FROM reminders WHERE id = ?;';

/**
 * Implementación SQLite de `ReminderRepository`.
 *
 * - Recibe la conexión `SQLiteDatabase` por constructor: no depende de
 *   React ni de ningún estado global, y puede probarse con dobles.
 * - Toda lectura une `warranties` mediante `INNER JOIN` y selecciona su
 *   `end_date`: el mapper rehidrata con `createReminder` sin consultas
 *   adicionales por fila.
 * - Todas las consultas con valores externos usan parámetros, nunca
 *   interpolación.
 * - `findByWarrantyId` se apoya en el índice
 *   `reminders_warranty_id_idx`.
 * - Los errores de SQLite (por ejemplo, la clave foránea con
 *   `ON DELETE RESTRICT` al referenciar una garantía inexistente) y de
 *   `createReminder` llegan al llamador sin envolver.
 */
export class SQLiteReminderRepository implements ReminderRepository {
  private readonly db: SQLiteDatabase;

  constructor(db: SQLiteDatabase) {
    this.db = db;
  }

  async findById(id: string): Promise<Reminder | null> {
    const row = await this.db.getFirstAsync<ReminderQueryRow>(SELECT_BY_ID, [
      id,
    ]);
    return row === null ? null : toReminder(row);
  }

  async findAll(): Promise<readonly Reminder[]> {
    const rows = await this.db.getAllAsync<ReminderQueryRow>(SELECT_ALL);
    return rows.map(toReminder);
  }

  async findByWarrantyId(warrantyId: string): Promise<readonly Reminder[]> {
    const rows = await this.db.getAllAsync<ReminderQueryRow>(
      SELECT_BY_WARRANTY_ID,
      [warrantyId],
    );
    return rows.map(toReminder);
  }

  async save(reminder: Reminder): Promise<void> {
    const row = toReminderRow(reminder);
    await this.db.runAsync(UPSERT_REMINDER, [
      row.id,
      row.warranty_id,
      row.offset_days,
      row.fire_at,
      row.notification_id,
      row.status,
      row.created_at,
    ]);
  }

  async delete(id: string): Promise<void> {
    await this.db.runAsync(DELETE_BY_ID, [id]);
  }
}
