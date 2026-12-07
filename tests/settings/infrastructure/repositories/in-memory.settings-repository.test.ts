import {
  createSettings,
  DEFAULT_SETTINGS,
  type Settings,
} from '../../../../src/settings/domain/entities/settings.entity';
import type { SettingsRepository } from '../../../../src/settings/domain/repositories/settings.repository';
import { InMemorySettingsRepository } from '../../../../src/settings/infrastructure/repositories/in-memory.settings-repository';
import { DemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-database';

function demoSettings(): Settings {
  return createSettings({
    currency: 'CLP',
    locale: 'es-CL',
    reminderOffsetsDays: [30, 7],
    notificationsEnabled: true,
    theme: 'light',
    expiringThresholdDays: 30,
    defaultWarrantyMonths: 12,
  });
}

function createRepository(): { database: DemoDatabase; repository: SettingsRepository } {
  const database = new DemoDatabase();
  const repository: SettingsRepository = new InMemorySettingsRepository(database);
  return { database, repository };
}

describe('InMemorySettingsRepository', () => {
  test('get devuelve DEFAULT_SETTINGS mientras no se haya guardado nada', async () => {
    const { repository } = createRepository();

    const settings = await repository.get();

    expect(settings).toEqual(DEFAULT_SETTINGS);
    expect(settings.currency).toBe(DEFAULT_SETTINGS.currency);
  });

  test('save persiste la fila única y get la devuelve', async () => {
    const { repository } = createRepository();
    const demo = demoSettings();

    await repository.save(demo);

    expect(await repository.get()).toEqual(demo);
  });

  test('save sobrescribe la fila anterior (singleton)', async () => {
    const { repository } = createRepository();
    await repository.save(demoSettings());
    const dark = createSettings({ ...demoSettings(), theme: 'dark' });

    await repository.save(dark);

    expect(await repository.get()).toEqual(dark);
  });
});
