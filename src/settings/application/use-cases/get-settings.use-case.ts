import type { Settings } from '../../domain/entities/settings.entity';
import type { SettingsRepository } from '../../domain/repositories/settings.repository';

/** Dependencias de `GetSettingsUseCase`. */
export interface GetSettingsUseCaseDependencies {
  readonly settingsRepository: SettingsRepository;
}

/**
 * Obtiene la configuración de la aplicación.
 *
 * Devuelve directamente el resultado de `SettingsRepository.get()`,
 * incluido el fallback a `DEFAULT_SETTINGS` que proporciona el repositorio
 * cuando aún no existe configuración persistida: el estado "sin
 * configurar" nunca sale del repositorio.
 */
export class GetSettingsUseCase {
  private readonly settingsRepository: SettingsRepository;

  constructor({ settingsRepository }: GetSettingsUseCaseDependencies) {
    this.settingsRepository = settingsRepository;
  }

  async execute(): Promise<Settings> {
    return this.settingsRepository.get();
  }
}
