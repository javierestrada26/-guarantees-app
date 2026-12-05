import type { Settings } from "../entities/settings.entity";

export interface SettingsRepository {
  /**
   * Devuelve `DEFAULT_SETTINGS` si aún no existe configuración
   * persistida: el estado "sin configurar" nunca sale del repositorio.
   */
  get(): Promise<Settings>;
  save(settings: Settings): Promise<void>;
}
