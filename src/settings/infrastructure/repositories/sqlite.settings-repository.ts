import type { SQLiteDatabase } from 'expo-sqlite';
import {
  DEFAULT_SETTINGS,
  type Settings,
} from '../../domain/entities/settings.entity';
import type { SettingsRepository } from '../../domain/repositories/settings.repository';
import {
  toSettings,
  toSettingsRow,
  type SettingsRow,
} from '../mappers/settings.mapper';

const SELECT_SINGLETON = 'SELECT * FROM settings WHERE id = 1;';

/** Upsert de la fila singleton y de sus siete ajustes modificables. */
const UPSERT_SETTINGS = `
INSERT INTO settings (id, currency, locale, reminder_offsets_days, notifications_enabled, theme, expiring_threshold_days, default_warranty_months)
VALUES (?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  currency = excluded.currency,
  locale = excluded.locale,
  reminder_offsets_days = excluded.reminder_offsets_days,
  notifications_enabled = excluded.notifications_enabled,
  theme = excluded.theme,
  expiring_threshold_days = excluded.expiring_threshold_days,
  default_warranty_months = excluded.default_warranty_months;
`;

/**
 * Implementación SQLite de `SettingsRepository`.
 *
 * - Recibe la conexión `SQLiteDatabase` por constructor y puede probarse
 *   con dobles, sin dependencias de React ni estado global.
 * - `DEFAULT_SETTINGS` es el fallback exclusivo de una fila ausente: una
 *   fila corrupta o un error de SQLite se propaga sin sustituirla.
 * - Todas las escrituras usan parámetros, nunca interpolación.
 */
export class SQLiteSettingsRepository implements SettingsRepository {
  private readonly db: SQLiteDatabase;

  constructor(db: SQLiteDatabase) {
    this.db = db;
  }

  async get(): Promise<Settings> {
    const row = await this.db.getFirstAsync<SettingsRow>(SELECT_SINGLETON);
    return row === null ? DEFAULT_SETTINGS : toSettings(row);
  }

  async save(settings: Settings): Promise<void> {
    const row = toSettingsRow(settings);
    await this.db.runAsync(UPSERT_SETTINGS, [
      row.id,
      row.currency,
      row.locale,
      row.reminder_offsets_days,
      row.notifications_enabled,
      row.theme,
      row.expiring_threshold_days,
      row.default_warranty_months,
    ]);
  }
}
