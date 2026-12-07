import { DemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-database';
import { InMemoryTransactionManager } from '../../../../src/shared/infrastructure/demo/in-memory-transaction-manager';
import { FixedClock } from '../../../../src/shared/infrastructure/demo/fixed-clock';
import { SequentialIdGenerator } from '../../../../src/shared/infrastructure/demo/sequential-id-generator';
import { InMemoryProductRepository } from '../../../../src/products/infrastructure/repositories/in-memory.product-repository';
import { InMemoryCategoryRepository } from '../../../../src/categories/infrastructure/repositories/in-memory.category-repository';
import { InMemoryStoreRepository } from '../../../../src/stores/infrastructure/repositories/in-memory.store-repository';
import { InMemoryWarrantyRepository } from '../../../../src/warranties/infrastructure/repositories/in-memory.warranty-repository';
import { InMemoryReminderRepository } from '../../../../src/reminders/infrastructure/repositories/in-memory.reminder-repository';
import { InMemoryAttachmentRepository } from '../../../../src/attachments/infrastructure/repositories/in-memory.attachment-repository';
import { InMemorySettingsRepository } from '../../../../src/settings/infrastructure/repositories/in-memory.settings-repository';
import { createCategory, type Category } from '../../../../src/categories/domain/entities/category.entity';
import { createStore, type Store } from '../../../../src/stores/domain/entities/store.entity';
import { createSettings, type Settings } from '../../../../src/settings/domain/entities/settings.entity';
import { createMoney } from '../../../../src/shared/domain/value-objects/money.vo';
import type { Clock } from '../../../../src/shared/domain/services/clock';
import type { AttachmentRepository } from '../../../../src/attachments/domain/repositories/attachment.repository';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import { ScheduleWarrantyRemindersUseCase } from '../../../../src/reminders/application/use-cases/schedule-warranty-reminders.use-case';
import {
  RegisterPurchaseUseCase,
  type RegisterPurchaseInput,
} from '../../../../src/products/application/use-cases/register-purchase.use-case';

const TODAY = '2026-11-19';

function demoCategory(): Category {
  return createCategory({
    id: 'category-demo-tecnologia',
    name: 'Tecnología',
    icon: 'laptopcomputer',
    color: '#5856D6',
    defaultWarrantyMonths: 12,
    isSystem: true,
    createdAt: '2026-01-01',
  });
}

function demoSettings(overrides: Partial<Settings> = {}): Settings {
  return createSettings({
    currency: 'CLP',
    locale: 'es-CL',
    reminderOffsetsDays: [30, 7],
    notificationsEnabled: true,
    theme: 'light',
    expiringThresholdDays: 30,
    defaultWarrantyMonths: 12,
    ...overrides,
  });
}

/** Envoltorio que falla al guardar adjuntos: para probar el rollback. */
function failingAttachmentRepository(inner: AttachmentRepository, failure: Error) {
  return {
    findById: (id: string) => inner.findById(id),
    findAll: () => inner.findAll(),
    findByOwner: (ownerType: 'product' | 'warranty' | 'claim', ownerId: string) =>
      inner.findByOwner(ownerType, ownerId),
    save: () => Promise.reject(failure),
    delete: (id: string) => inner.delete(id),
  } satisfies AttachmentRepository;
}

async function createFixture(
  options: { settings?: Settings; attachmentFailure?: Error; clock?: Clock } = {},
) {
  const database = new DemoDatabase();
  database.collection<Category>('categories').set('category-demo-tecnologia', demoCategory());

  const settingsRepository = new InMemorySettingsRepository(database);
  await settingsRepository.save(options.settings ?? demoSettings());

  const transactionManager = new InMemoryTransactionManager(database);
  const reminderRepository = new InMemoryReminderRepository(database);
  const warrantyRepository = new InMemoryWarrantyRepository(database);
  const attachmentRepository = new InMemoryAttachmentRepository(database);
  const innerSchedule = new ScheduleWarrantyRemindersUseCase({
    warrantyRepository,
    reminderRepository,
    settingsRepository,
    clock: new FixedClock(TODAY),
    idGenerator: new SequentialIdGenerator('aviso'),
    transactionManager,
  });

  const clock = options.clock ?? { today: jest.fn().mockReturnValue(TODAY) };
  const useCase = new RegisterPurchaseUseCase({
    productRepository: new InMemoryProductRepository(database),
    categoryRepository: new InMemoryCategoryRepository(database),
    storeRepository: new InMemoryStoreRepository(database),
    warrantyRepository,
    attachmentRepository: options.attachmentFailure
      ? failingAttachmentRepository(attachmentRepository, options.attachmentFailure)
      : attachmentRepository,
    scheduleWarrantyReminders: innerSchedule,
    clock,
    idGenerator: new SequentialIdGenerator('alta'),
    transactionManager,
  });

  return {
    database,
    clock,
    settingsRepository,
    products: new InMemoryProductRepository(database),
    stores: new InMemoryStoreRepository(database),
    warranties: warrantyRepository,
    reminders: reminderRepository,
    attachments: attachmentRepository,
    useCase,
  };
}

function validInput(overrides: Partial<RegisterPurchaseInput> = {}): RegisterPurchaseInput {
  return {
    productName: 'Hervidor Oster',
    storeName: 'Falabella',
    categoryId: 'category-demo-tecnologia',
    purchaseDate: '2026-11-18',
    purchasePrice: createMoney(3499000, 'CLP'),
    warrantyMonths: 12,
    receipt: {
      fileName: 'recibo-captura.jpg',
      fileUri: 'demo://captures/recibo.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 204800,
    },
    ...overrides,
  };
}

describe('RegisterPurchaseUseCase', () => {
  test('crea tienda, producto, garantía base, recordatorios y recibo con una sola fecha', async () => {
    const fixture = await createFixture();

    const result = await fixture.useCase.execute(validInput());

    // Ids en orden de creación: tienda, producto, garantía, (avisos aparte), recibo.
    expect(result).toEqual({
      productId: 'alta-2',
      storeId: 'alta-1',
      warrantyId: 'alta-3',
      reminderIds: ['aviso-1', 'aviso-2'],
      attachmentId: 'alta-4',
    });

    const store = await fixture.stores.findById('alta-1');
    expect(store?.name).toBe('Falabella');
    expect(store?.createdAt).toBe(TODAY);

    const product = await fixture.products.findById('alta-2');
    expect(product).toMatchObject({
      name: 'Hervidor Oster',
      categoryId: 'category-demo-tecnologia',
      storeId: 'alta-1',
      purchaseDate: '2026-11-18',
      createdAt: TODAY,
      updatedAt: TODAY,
    });
    expect(product?.purchasePrice).toEqual(createMoney(3499000, 'CLP'));

    const warranty = await fixture.warranties.findById('alta-3');
    expect(warranty).toMatchObject({
      productId: 'alta-2',
      type: 'manufacturer',
      provider: 'Fabricante',
      startDate: '2026-11-18',
      endDate: '2027-11-18',
      durationMonths: 12,
      isArchived: false,
      createdAt: TODAY,
      updatedAt: TODAY,
    });

    const reminders = await fixture.reminders.findAll();
    expect(reminders.map((r) => r.offsetDays)).toEqual([30, 7]);
    expect(reminders.every((r) => r.warrantyId === 'alta-3')).toBe(true);
    expect(reminders.every((r) => r.status === 'scheduled')).toBe(true);
    expect(reminders[0]?.fireAt).toBe('2027-10-19');
    expect(reminders[1]?.fireAt).toBe('2027-11-11');

    const receipt = await fixture.attachments.findById('alta-4');
    expect(receipt).toMatchObject({
      ownerType: 'product',
      ownerId: 'alta-2',
      kind: 'receipt',
      fileName: 'recibo-captura.jpg',
      fileUri: 'demo://captures/recibo.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 204800,
      createdAt: TODAY,
    });
  });

  test('reutiliza la tienda existente por nombre sin distinguir mayúsculas', async () => {
    const fixture = await createFixture();
    const existing: Store = createStore({
      id: 'store-falabella',
      name: 'FALABELLA',
      createdAt: '2026-01-01',
    });
    fixture.database.collection<Store>('stores').set(existing.id, existing);

    const result = await fixture.useCase.execute(validInput({ storeName: 'falabella' }));

    expect(result.storeId).toBe('store-falabella');
    expect(await fixture.stores.findAll()).toEqual([existing]);
  });

  test('sin recibo no crea adjunto y devuelve attachmentId null', async () => {
    const fixture = await createFixture();

    const result = await fixture.useCase.execute(validInput({ receipt: undefined }));

    expect(result.attachmentId).toBeNull();
    expect(await fixture.attachments.findAll()).toEqual([]);
  });

  test('un fallo intermedio revierte TODAS las escrituras de la operación', async () => {
    const failure = new Error('fallo de escritura del adjunto');
    const fixture = await createFixture({ attachmentFailure: failure });

    await expect(fixture.useCase.execute(validInput())).rejects.toBe(failure);

    expect(await fixture.products.findAll()).toEqual([]);
    expect(await fixture.warranties.findAll()).toEqual([]);
    expect(await fixture.reminders.findAll()).toEqual([]);
    expect(await fixture.attachments.findAll()).toEqual([]);
    // La tienda creada dentro de la transacción también se revierte.
    expect(await fixture.stores.findAll()).toEqual([]);
  });

  test('usa una única llamada a Clock.today() para sus propias filas', async () => {
    const today = jest.fn().mockReturnValue(TODAY);
    const fixture = await createFixture({ clock: { today } });

    await fixture.useCase.execute(validInput({ receipt: undefined }));

    expect(today).toHaveBeenCalledTimes(1);
  });

  test('lanza NotFoundError por categoría inexistente y no crea nada', async () => {
    const fixture = await createFixture();

    let thrown: unknown;
    try {
      await fixture.useCase.execute(validInput({ categoryId: 'category-inexistente' }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Category');
    expect(await fixture.stores.findAll()).toEqual([]);
    expect(await fixture.products.findAll()).toEqual([]);
  });

  test('respeta notificationsEnabled=false: no crea recordatorios', async () => {
    const fixture = await createFixture({
      settings: demoSettings({ notificationsEnabled: false }),
    });

    const result = await fixture.useCase.execute(validInput());

    expect(result.reminderIds).toEqual([]);
    expect(await fixture.reminders.findAll()).toEqual([]);
  });

  test('omite los offsets con fecha de disparo pasada (compra antigua)', async () => {
    const fixture = await createFixture();

    const result = await fixture.useCase.execute(
      validInput({ purchaseDate: '2020-01-01', receipt: undefined }),
    );

    expect(result.reminderIds).toEqual([]);
    expect(await fixture.reminders.findAll()).toEqual([]);
  });

  test('propaga el DomainValidationError de la factoría sin dejar filas', async () => {
    const fixture = await createFixture();

    let thrown: unknown;
    try {
      await fixture.useCase.execute(validInput({ storeName: '   ' }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('name');
    expect(await fixture.stores.findAll()).toEqual([]);
    expect(await fixture.products.findAll()).toEqual([]);
  });
});
