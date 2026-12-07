import { DomainValidationError } from '../../../shared/domain/errors/domain.errors';
import {
  isSupportedCurrency,
  type CurrencyCode,
} from '../../../shared/domain/value-objects/money.vo';

export type Theme = 'system' | 'light' | 'dark';

/**
 * Configuración de la aplicación. Es un singleton: existe una única
 * instancia persistida (se rehidrata desde almacenamiento, por eso las
 * uniones se validan también en runtime).
 */
export interface Settings {
  readonly currency: CurrencyCode;
  readonly locale: string;
  readonly reminderOffsetsDays: readonly number[];
  readonly notificationsEnabled: boolean;
  readonly theme: Theme;
  readonly expiringThresholdDays: number;
  readonly defaultWarrantyMonths: number;
}

/** Cambios parciales aplicables con `updateSettings` (todos los campos). */
export type SettingsChanges = Partial<Settings>;

/** Temas soportados. */
const SUPPORTED_THEMES = ['system', 'light', 'dark'] as const;

/**
 * Valores por defecto de la configuración. Se construye con
 * `createSettings` para que las invariantes se verifiquen en la carga del
 * módulo.
 */
export const DEFAULT_SETTINGS: Settings = createSettings({
  currency: 'CLP',
  locale: 'es-CL',
  reminderOffsetsDays: [30, 7],
  notificationsEnabled: true,
  theme: 'light',
  expiringThresholdDays: 30,
  defaultWarrantyMonths: 12,
});

/**
 * Factoría de `Settings`. Valida:
 * - `expiringThresholdDays` entero >= 0.
 * - `defaultWarrantyMonths` entero entre 1 y 240.
 * - `reminderOffsetsDays` con enteros estrictamente positivos (una lista
 *   vacía es válida: el usuario prefiera no recibir recordatorios).
 * - `currency` soportada y `theme` soportado (validación runtime porque el
 *   singleton se rehidrata desde persistencia).
 *
 * `locale` se recorta (sin validar formato) y `reminderOffsetsDays` se
 * copia defensivamente para que nadie pueda mutar el array desde fuera.
 */
export function createSettings(settings: Settings): Settings {
  if (!isSupportedCurrency(settings.currency)) {
    throw new DomainValidationError(
      `Moneda no soportada: '${settings.currency}'.`,
      'currency',
    );
  }

  if (!SUPPORTED_THEMES.includes(settings.theme)) {
    throw new DomainValidationError(
      `'theme' debe ser uno de: ${SUPPORTED_THEMES.join(', ')}; se recibió '${settings.theme}'.`,
      'theme',
    );
  }

  if (
    !Number.isInteger(settings.expiringThresholdDays) ||
    settings.expiringThresholdDays < 0
  ) {
    throw new DomainValidationError(
      `'expiringThresholdDays' debe ser un entero mayor o igual a 0, se recibió ${settings.expiringThresholdDays}.`,
      'expiringThresholdDays',
    );
  }

  if (
    !Number.isInteger(settings.defaultWarrantyMonths) ||
    settings.defaultWarrantyMonths < 1 ||
    settings.defaultWarrantyMonths > 240
  ) {
    throw new DomainValidationError(
      `'defaultWarrantyMonths' debe ser un entero entre 1 y 240, se recibió ${settings.defaultWarrantyMonths}.`,
      'defaultWarrantyMonths',
    );
  }

  for (const offsetDays of settings.reminderOffsetsDays) {
    if (!Number.isInteger(offsetDays) || offsetDays <= 0) {
      throw new DomainValidationError(
        `'reminderOffsetsDays' debe contener solo enteros positivos, se encontró ${offsetDays}.`,
        'reminderOffsetsDays',
      );
    }
  }

  return {
    ...settings,
    locale: settings.locale.trim(),
    reminderOffsetsDays: [...settings.reminderOffsetsDays],
  };
}

/**
 * Devuelve una nueva `Settings` aplicando `changes` sobre `settings`
 * (inmutabilidad: no muta la original). Omitir un campo (o pasarlo como
 * `undefined`) conserva el valor actual; la validación se delega en
 * `createSettings`.
 */
export function updateSettings(
  settings: Settings,
  changes: SettingsChanges,
): Settings {
  return createSettings({
    currency: changes.currency ?? settings.currency,
    locale: changes.locale ?? settings.locale,
    reminderOffsetsDays:
      changes.reminderOffsetsDays ?? settings.reminderOffsetsDays,
    notificationsEnabled:
      changes.notificationsEnabled ?? settings.notificationsEnabled,
    theme: changes.theme ?? settings.theme,
    expiringThresholdDays:
      changes.expiringThresholdDays ?? settings.expiringThresholdDays,
    defaultWarrantyMonths:
      changes.defaultWarrantyMonths ?? settings.defaultWarrantyMonths,
  });
}
