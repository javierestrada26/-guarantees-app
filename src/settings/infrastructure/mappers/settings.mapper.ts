import {
  createSettings,
  type Settings,
  type Theme,
} from '../../domain/entities/settings.entity';
import { DomainValidationError } from '../../../shared/domain/errors/domain.errors';
import type { CurrencyCode } from '../../../shared/domain/value-objects/money.vo';

/**
 * Fila de la tabla `settings` tal como se almacena en SQLite.
 *
 * Las columnas usan `snake_case`; el dominio conserva su `camelCase`.
 * `reminder_offsets_days` contiene un array serializado como texto JSON y
 * `notifications_enabled` usa los enteros SQLite `0 | 1`.
 */
export interface SettingsRow {
  readonly id: number;
  readonly currency: CurrencyCode;
  readonly locale: string;
  readonly reminder_offsets_days: string;
  readonly notifications_enabled: 0 | 1;
  readonly theme: Theme;
  readonly expiring_threshold_days: number;
  readonly default_warranty_months: number;
}

/**
 * Parsea únicamente la estructura del JSON persistido.
 *
 * La factoría valida después los elementos del array. Los errores de
 * sintaxis y una raíz distinta de array se normalizan como el mismo dato
 * persistido inválido: `DomainValidationError` en `reminderOffsetsDays`.
 */
function parseReminderOffsetsDays(serialized: string): readonly number[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new DomainValidationError(
      `'reminderOffsetsDays' debe contener un array JSON válido; se recibió '${serialized}'.`,
      'reminderOffsetsDays',
    );
  }

  if (!Array.isArray(parsed)) {
    throw new DomainValidationError(
      `'reminderOffsetsDays' debe tener una raíz JSON de tipo array; se recibió '${serialized}'.`,
      'reminderOffsetsDays',
    );
  }

  return parsed;
}

/**
 * Convierte la fila singleton de `settings` en una entidad de dominio.
 *
 * `createSettings` se ejecuta fuera del bloque que normaliza los errores
 * estructurales de JSON: sus errores de moneda, tema, umbral o elementos
 * del array se propagan sin envolver.
 */
export function toSettings(row: SettingsRow): Settings {
  const reminderOffsetsDays = parseReminderOffsetsDays(
    row.reminder_offsets_days,
  );

  return createSettings({
    currency: row.currency,
    locale: row.locale,
    reminderOffsetsDays,
    notificationsEnabled: row.notifications_enabled === 1,
    theme: row.theme,
    expiringThresholdDays: row.expiring_threshold_days,
    defaultWarrantyMonths: row.default_warranty_months,
  });
}

/** Convierte una entidad de dominio en la fila singleton de `settings`. */
export function toSettingsRow(settings: Settings): SettingsRow {
  return {
    id: 1,
    currency: settings.currency,
    locale: settings.locale,
    reminder_offsets_days: JSON.stringify(settings.reminderOffsetsDays),
    notifications_enabled: settings.notificationsEnabled ? 1 : 0,
    theme: settings.theme,
    expiring_threshold_days: settings.expiringThresholdDays,
    default_warranty_months: settings.defaultWarrantyMonths,
  };
}
