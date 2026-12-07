import {
  updateSettings,
  type Settings,
} from '../../../../src/settings/domain/entities/settings.entity';
import type { SettingsRepository } from '../../../../src/settings/domain/repositories/settings.repository';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import { UpdateSettingsUseCase } from '../../../../src/settings/application/use-cases/update-settings.use-case';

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

/** Doble de `SettingsRepository`: importan `get` y `save`. */
function createSettingsRepositoryDouble(): {
  repository: SettingsRepository;
  get: jest.Mock;
  save: jest.Mock;
} {
  const get = jest.fn().mockResolvedValue(persistedSettings());
  const save = jest.fn().mockResolvedValue(undefined);
  const repository: SettingsRepository = { get, save };
  return { repository, get, save };
}

describe('UpdateSettingsUseCase', () => {
  test('aplica cambios parciales sobre la configuración actual, guarda y devuelve', async () => {
    const { repository, get, save } = createSettingsRepositoryDouble();
    const useCase = new UpdateSettingsUseCase({ settingsRepository: repository });

    const updated = await useCase.execute({
      theme: 'light',
      expiringThresholdDays: 14,
    });

    const expected = updateSettings(persistedSettings(), {
      theme: 'light',
      expiringThresholdDays: 14,
    });
    expect(get).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
    expect(updated).toEqual(expected);
    // Los campos no incluidos en los cambios conservan su valor actual.
    expect(updated.currency).toBe('USD');
    expect(updated.notificationsEnabled).toBe(false);
    expect(updated.reminderOffsetsDays).toEqual([3, 14]);
    expect(updated.defaultWarrantyMonths).toBe(24);
  });

  test('los cambios de notificaciones y umbrales no interactúan con recordatorios', async () => {
    const { repository, get, save } = createSettingsRepositoryDouble();
    const useCase = new UpdateSettingsUseCase({ settingsRepository: repository });

    const updated = await useCase.execute({
      notificationsEnabled: true,
      reminderOffsetsDays: [1, 7],
      expiringThresholdDays: 30,
    });

    const expected = updateSettings(persistedSettings(), {
      notificationsEnabled: true,
      reminderOffsetsDays: [1, 7],
      expiringThresholdDays: 30,
    });
    // El caso de uso solo depende de `SettingsRepository`: sin consultar
    // ni modificar recordatorios, los nuevos valores aplican a
    // operaciones futuras.
    expect(get).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
    expect(updated).toEqual(expected);
  });

  test('lanza DomainValidationError y no guarda cuando la validación falla', async () => {
    const { repository, save } = createSettingsRepositoryDouble();
    const useCase = new UpdateSettingsUseCase({ settingsRepository: repository });

    let thrown: unknown;
    try {
      // Umbral negativo: tipado correctamente, pero viola la invariante
      // de dominio 'entero mayor o igual a 0'.
      await useCase.execute({ expiringThresholdDays: -1 });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe(
      'expiringThresholdDays',
    );
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga sin envolver el error del repositorio al leer', async () => {
    const { repository, get, save } = createSettingsRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    get.mockRejectedValue(failure);
    const useCase = new UpdateSettingsUseCase({ settingsRepository: repository });

    await expect(useCase.execute({ theme: 'light' })).rejects.toBe(failure);
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga sin envolver el error del repositorio al guardar', async () => {
    const { repository, save } = createSettingsRepositoryDouble();
    const failure = new Error('fallo de escritura del almacenamiento');
    save.mockRejectedValue(failure);
    const useCase = new UpdateSettingsUseCase({ settingsRepository: repository });

    await expect(useCase.execute({ theme: 'light' })).rejects.toBe(failure);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
