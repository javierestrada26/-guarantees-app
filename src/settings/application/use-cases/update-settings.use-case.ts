import {
  updateSettings,
  type Settings,
  type SettingsChanges,
} from '../../domain/entities/settings.entity';
import type { SettingsRepository } from '../../domain/repositories/settings.repository';

/**
 * Actualiza la configuración de la aplicación.
 *
 * - Obtiene la configuración actual mediante `SettingsRepository.get()`
 *   (incluido el fallback a `DEFAULT_SETTINGS` cuando aún no existe
 *   configuración persistida).
 * - Aplica los cambios con `updateSettings` (semántica de campos
 *   opcionales: un campo omitido o con valor `undefined` conserva su
 *   valor actual); sus `DomainValidationError` se propagan sin envolver
 *   y en ese caso no se ejecuta `save`.
 * - Ejecuta `save` y devuelve la configuración actualizada.
 * - No interactúa con `ReminderRepository` ni modifica recordatorios
 *   existentes: los nuevos valores de `notificationsEnabled`,
 *   `reminderOffsetsDays` y `expiringThresholdDays` aplican a
 *   operaciones futuras (reprogramar o cancelar recordatorios sería
 *   una intención independiente, fuera del alcance de esta spec).
 */
/** Dependencias de `UpdateSettingsUseCase`. */
export interface UpdateSettingsUseCaseDependencies {
  readonly settingsRepository: SettingsRepository;
}

export class UpdateSettingsUseCase {
  private readonly settingsRepository: SettingsRepository;

  constructor({ settingsRepository }: UpdateSettingsUseCaseDependencies) {
    this.settingsRepository = settingsRepository;
  }

  async execute(changes: SettingsChanges): Promise<Settings> {
    const current = await this.settingsRepository.get();
    const updated = updateSettings(current, changes);
    await this.settingsRepository.save(updated);
    return updated;
  }
}
