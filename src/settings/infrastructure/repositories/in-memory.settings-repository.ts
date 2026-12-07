import {
  DEFAULT_SETTINGS,
  type Settings,
} from '../../domain/entities/settings.entity';
import type { SettingsRepository } from '../../domain/repositories/settings.repository';
import type { DemoDatabase } from '../../../shared/infrastructure/demo/demo-database';

/**
 * Implementación en memoria de `SettingsRepository` (SPEC 11).
 *
 * La fila única de ajustes vive en `DemoDatabase` (fuera de las colecciones):
 * `get` devuelve `DEFAULT_SETTINGS` mientras no se haya guardado nada, el
 * mismo contrato que la versión SQLite.
 */
export class InMemorySettingsRepository implements SettingsRepository {
  private readonly database: DemoDatabase;

  constructor(database: DemoDatabase) {
    this.database = database;
  }

  async get(): Promise<Settings> {
    return this.database.getSettings<Settings>() ?? DEFAULT_SETTINGS;
  }

  async save(settings: Settings): Promise<void> {
    this.database.setSettings(settings);
  }
}
