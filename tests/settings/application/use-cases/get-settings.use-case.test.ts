import {
  DEFAULT_SETTINGS,
  type Settings,
} from '../../../../src/settings/domain/entities/settings.entity';
import type { SettingsRepository } from '../../../../src/settings/domain/repositories/settings.repository';
import { GetSettingsUseCase } from '../../../../src/settings/application/use-cases/get-settings.use-case';

/** Configuración persistida por el usuario, distinta de los defaults. */
function persistedSettings(): Settings {
  return {
    currency: 'USD',
    locale: 'en-US',
    reminderOffsetsDays: [3, 14],
    notificationsEnabled: false,
    theme: 'dark',
    expiringThresholdDays: 7,
    defaultWarrantyMonths: 24,
  };
}

/** Doble de `SettingsRepository`: solo importa `get`. */
function createSettingsRepositoryDouble(): {
  repository: SettingsRepository;
  get: jest.Mock;
} {
  const get = jest.fn();
  const repository: SettingsRepository = {
    get,
    save: jest.fn(),
  };
  return { repository, get };
}

describe('GetSettingsUseCase', () => {
  test('devuelve la configuración persistida directamente del repositorio', async () => {
    const { repository, get } = createSettingsRepositoryDouble();
    const settings = persistedSettings();
    get.mockResolvedValue(settings);
    const useCase = new GetSettingsUseCase({ settingsRepository: repository });

    const result = await useCase.execute();

    expect(get).toHaveBeenCalledTimes(1);
    expect(result).toEqual(settings);
  });

  test('devuelve el fallback del puerto cuando aún no existe configuración persistida', async () => {
    const { repository, get } = createSettingsRepositoryDouble();
    // El repositorio garantiza el fallback: nunca devuelve ausencia.
    get.mockResolvedValue(DEFAULT_SETTINGS);
    const useCase = new GetSettingsUseCase({ settingsRepository: repository });

    const result = await useCase.execute();

    expect(get).toHaveBeenCalledTimes(1);
    expect(result).toEqual(DEFAULT_SETTINGS);
  });

  test('propaga sin envolver el error del repositorio al leer', async () => {
    const { repository, get } = createSettingsRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    get.mockRejectedValue(failure);
    const useCase = new GetSettingsUseCase({ settingsRepository: repository });

    await expect(useCase.execute()).rejects.toBe(failure);
  });
});
