import {
  FakeAttachmentRepository,
  FakeCategoryRepository,
  FakeClaimRepository,
  FakeDatabase,
  FakeProductRepository,
  FakeReminderRepository,
  FakeSettingsRepository,
  FakeStoreRepository,
  FakeTransactionManager,
  FakeWarrantyRepository,
  fixedClock,
} from '../../../helpers/fake-persistence';
import { seedDemoScenario } from '../../../helpers/demo-scenario';
import type { BackupDocumentV1 } from '../../../../src/backups/application/use-cases/create-backup.use-case';
import {
  CreateBackupUseCase,
} from '../../../../src/backups/application/use-cases/create-backup.use-case';
import type { BackupFileGateway } from '../../../../src/backups/application/ports/backup-file-gateway';

const TODAY = '2026-12-07';

async function createFixture() {
  const database = new FakeDatabase();
  seedDemoScenario(database);

  const save = jest.fn().mockResolvedValue(undefined);
  const gateway: BackupFileGateway = { save, load: jest.fn() };

  const useCase = new CreateBackupUseCase({
    categoryRepository: new FakeCategoryRepository(database),
    storeRepository: new FakeStoreRepository(database),
    productRepository: new FakeProductRepository(database),
    warrantyRepository: new FakeWarrantyRepository(database),
    reminderRepository: new FakeReminderRepository(database),
    claimRepository: new FakeClaimRepository(database),
    attachmentRepository: new FakeAttachmentRepository(database),
    settingsRepository: new FakeSettingsRepository(database),
    backupFileGateway: gateway,
    clock: fixedClock(TODAY),
  });

  return { database, save, useCase };
}

describe('CreateBackupUseCase (SPEC 13)', () => {
  test('recolecta todas las entidades y ajustes en un documento version 1', async () => {
    const { database, save, useCase } = await createFixture();

    const result = await useCase.execute();

    expect(save).toHaveBeenCalledTimes(1);
    const document: BackupDocumentV1 = save.mock.calls[0]![0] as BackupDocumentV1;

    expect(document.version).toBe(1);
    expect(document.exportedAt).toBe(TODAY);
    // Todas las colecciones del escenario demo, completas.
    expect(document.categories).toEqual(
      await new FakeCategoryRepository(database).findAll(),
    );
    expect(document.stores).toEqual(await new FakeStoreRepository(database).findAll());
    expect(document.warranties).toEqual(await new FakeWarrantyRepository(database).findAll());
    expect(document.reminders).toEqual(await new FakeReminderRepository(database).findAll());
    expect(document.attachments).toEqual(await new FakeAttachmentRepository(database).findAll());
    expect(document.settings).toEqual(await new FakeSettingsRepository(database).get());

    const products = await new FakeProductRepository(database).findAll();
    expect(document.products).toEqual(products);
    // Devuelve la cantidad de compras incluidas.
    expect(result.purchasesCount).toBe(products.length);
  });

  test('propaga sin envolver un fallo del gateway', async () => {
    const { save, useCase } = await createFixture();
    const failure = new Error('no se pudo escribir el archivo');
    save.mockRejectedValue(failure);

    await expect(useCase.execute()).rejects.toBe(failure);
  });
});
