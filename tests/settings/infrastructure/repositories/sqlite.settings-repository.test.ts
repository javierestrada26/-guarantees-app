import type { SQLiteDatabase } from 'expo-sqlite';
import {
  createSettings,
  DEFAULT_SETTINGS,
  type Settings,
} from '../../../../src/settings/domain/entities/settings.entity';
import type { SettingsRepository } from '../../../../src/settings/domain/repositories/settings.repository';
import type { SettingsRow } from '../../../../src/settings/infrastructure/mappers/settings.mapper';
import { SQLiteSettingsRepository } from '../../../../src/settings/infrastructure/repositories/sqlite.settings-repository';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

function fullRow(): SettingsRow {
  return {
    id: 1,
    currency: 'USD',
    locale: 'en-US',
    reminder_offsets_days: '[90,7,90]',
    notifications_enabled: 0,
    theme: 'dark',
    expiring_threshold_days: 45,
    default_warranty_months: 24,
  };
}

const fullSettings: Settings = {
  currency: 'USD',
  locale: 'en-US',
  reminderOffsetsDays: [90, 7, 90],
  notificationsEnabled: false,
  theme: 'dark',
  expiringThresholdDays: 45,
  defaultWarrantyMonths: 24,
};

/** Doble de `SQLiteDatabase`: solo los métodos que usa el repositorio. */
function createDatabaseDouble(): {
  db: SQLiteDatabase;
  getFirstAsync: jest.Mock;
  runAsync: jest.Mock;
} {
  const getFirstAsync = jest.fn();
  const runAsync = jest.fn().mockResolvedValue(undefined);
  const db = {
    getFirstAsync,
    runAsync,
  } as unknown as SQLiteDatabase;
  return { db, getFirstAsync, runAsync };
}

/** La anotación comprueba en compilación que se implementa el contrato. */
function createRepository() {
  const double = createDatabaseDouble();
  const repository: SettingsRepository = new SQLiteSettingsRepository(
    double.db,
  );
  return { repository, ...double };
}

describe('SQLiteSettingsRepository', () => {
  describe('get', () => {
    test('lee id = 1 y rehidrata la fila existente mediante el mapper', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(fullRow());

      const settings = await repository.get();

      expect(getFirstAsync).toHaveBeenCalledTimes(1);
      expect(getFirstAsync).toHaveBeenCalledWith(
        'SELECT * FROM settings WHERE id = 1;',
      );
      expect(settings).toEqual(fullSettings);
      expect(settings).not.toEqual(DEFAULT_SETTINGS);
    });

    test('devuelve DEFAULT_SETTINGS únicamente cuando no existe la fila', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue(null);

      await expect(repository.get()).resolves.toBe(DEFAULT_SETTINGS);
      expect(getFirstAsync).toHaveBeenCalledTimes(1);
    });

    test('rechaza una fila corrupta sin devolver valores por defecto', async () => {
      const { repository, getFirstAsync } = createRepository();
      getFirstAsync.mockResolvedValue({
        ...fullRow(),
        reminder_offsets_days: '[90,7,',
      });

      await expect(repository.get()).rejects.toBeInstanceOf(
        DomainValidationError,
      );
    });

    test('propaga sin envolver el error de SQLite sin usar fallback', async () => {
      const { repository, getFirstAsync } = createRepository();
      const failure = new Error('SQLITE_CANTOPEN: lectura no disponible.');
      getFirstAsync.mockRejectedValue(failure);

      await expect(repository.get()).rejects.toBe(failure);
    });
  });

  describe('save', () => {
    test('realiza upsert sobre id = 1 con todos los ajustes parametrizados', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createSettings(fullSettings));

      expect(runAsync).toHaveBeenCalledTimes(1);
      expect(runAsync).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT(id) DO UPDATE SET'),
        [1, 'USD', 'en-US', '[90,7,90]', 0, 'dark', 45, 24],
      );
      expect(String(runAsync.mock.calls[0]?.[0])).toContain(
        'INSERT INTO settings',
      );
    });

    test('actualiza los siete ajustes sin modificar el id singleton', async () => {
      const { repository, runAsync } = createRepository();

      await repository.save(createSettings(fullSettings));

      const source = String(runAsync.mock.calls[0]?.[0]);
      const updateColumns = [
        'currency',
        'locale',
        'reminder_offsets_days',
        'notifications_enabled',
        'theme',
        'expiring_threshold_days',
        'default_warranty_months',
      ];
      updateColumns.forEach((column) => {
        expect(source).toContain(`${column} = excluded.${column}`);
      });
      expect(source).not.toContain('id = excluded.id');
    });

    test('propaga sin envolver el error de SQLite', async () => {
      const { repository, runAsync } = createRepository();
      const failure = new Error('SQLITE_CONSTRAINT: fallo de escritura.');
      runAsync.mockRejectedValue(failure);

      await expect(
        repository.save(createSettings(fullSettings)),
      ).rejects.toBe(failure);
      expect(runAsync).toHaveBeenCalledTimes(1);
    });
  });
});
