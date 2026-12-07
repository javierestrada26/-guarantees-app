import { DemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-database';
import { seedDemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-seed';
import { FixedClock, DEMO_TODAY } from '../../../../src/shared/infrastructure/demo/fixed-clock';
import { InMemoryProductRepository } from '../../../../src/products/infrastructure/repositories/in-memory.product-repository';
import { InMemoryCategoryRepository } from '../../../../src/categories/infrastructure/repositories/in-memory.category-repository';
import { InMemoryStoreRepository } from '../../../../src/stores/infrastructure/repositories/in-memory.store-repository';
import { InMemoryWarrantyRepository } from '../../../../src/warranties/infrastructure/repositories/in-memory.warranty-repository';
import { InMemorySettingsRepository } from '../../../../src/settings/infrastructure/repositories/in-memory.settings-repository';
import { InMemoryReminderRepository } from '../../../../src/reminders/infrastructure/repositories/in-memory.reminder-repository';
import { cancelReminder, type Reminder } from '../../../../src/reminders/domain/entities/reminder.entity';
import { createSettings } from '../../../../src/settings/domain/entities/settings.entity';
import { createProduct } from '../../../../src/products/domain/entities/product.entity';
import { createWarranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import { createMoney } from '../../../../src/shared/domain/value-objects/money.vo';
import { ListPurchaseItemsUseCase } from '../../../../src/products/application/use-cases/list-purchase-items.use-case';
import { GetWarrantyDashboardUseCase } from '../../../../src/warranties/application/use-cases/get-warranty-dashboard.use-case';

async function createFixture(database = new DemoDatabase()) {
  seedDemoDatabase(database);

  const settingsRepository = new InMemorySettingsRepository(database);
  const reminderRepository = new InMemoryReminderRepository(database);
  const listPurchaseItems = new ListPurchaseItemsUseCase({
    productRepository: new InMemoryProductRepository(database),
    categoryRepository: new InMemoryCategoryRepository(database),
    storeRepository: new InMemoryStoreRepository(database),
    warrantyRepository: new InMemoryWarrantyRepository(database),
    settingsRepository,
    clock: new FixedClock(DEMO_TODAY),
  });
  const useCase = new GetWarrantyDashboardUseCase({
    listPurchaseItems,
    reminderRepository,
    settingsRepository,
    clock: new FixedClock(DEMO_TODAY),
  });

  return { database, settingsRepository, reminderRepository, useCase };
}

describe('GetWarrantyDashboardUseCase', () => {
  test('resume el estado demo a 2026-11-19 con los valores del prototipo', async () => {
    const { useCase } = await createFixture();

    const summary = await useCase.execute();

    expect(summary.totalCount).toBe(8);
    expect(summary.activeCount).toBe(6);
    expect(summary.protectedAmount).toEqual(createMoney(404994000, 'CLP'));
    expect(summary.activeWarranties).toBe(4);
    expect(summary.expiringWarranties).toBe(2);
    expect(summary.expiredWarranties).toBe(2);
    expect(summary.expiringThisMonth).toBe(1);
    expect(summary.remindersNext30Days).toBe(3);
    expect(summary.upcoming.map((item) => item.product.id)).toEqual([
      'product-demo-1',
      'product-demo-2',
      'product-demo-3',
      'product-demo-4',
      'product-demo-6',
    ]);
  });

  test('los avisos de los próximos 30 días excluyen cancelados, enviados y pasados', async () => {
    const { database, reminderRepository, useCase } = await createFixture();
    const row = database.collection<Reminder>('reminders').get('reminder-demo-1-7')!;
    await reminderRepository.save(cancelReminder(row));

    const summary = await useCase.execute();

    // Se cancela el aviso del refri (2026-11-21): quedan macbook 7 y iphone 30.
    expect(summary.remindersNext30Days).toBe(2);
  });

  test('expiringThisMonth cuenta solo los vencimientos del mes aún no pasados', async () => {
    const database = new DemoDatabase();
    const { useCase } = await createFixture(database);

    // Compra que venció el 2026-11-01: mismo mes que DEMO_TODAY, pero pasada.
    const product = createProduct({
      id: 'product-mes',
      name: 'Compra de noviembre',
      categoryId: 'category-demo-otros',
      purchaseDate: '2026-05-01',
      purchasePrice: createMoney(100000, 'CLP'),
      createdAt: '2026-05-01',
      updatedAt: '2026-05-01',
    });
    const warranty = createWarranty(
      {
        id: 'warranty-mes',
        productId: product.id,
        type: 'manufacturer',
        provider: 'Fabricante',
        startDate: product.purchaseDate,
        durationMonths: 6, // vence 2026-11-01: mismo mes, pero ya pasada
        isArchived: false,
        createdAt: product.purchaseDate,
        updatedAt: product.purchaseDate,
      },
      product.purchaseDate,
    );
    database.collection('products').set(product.id, product);
    database.collection('warranties').set(warranty.id, warranty);

    const summary = await useCase.execute();

    expect(summary.expiringThisMonth).toBe(1); // solo el refri (2026-11-28)
    expect(summary.totalCount).toBe(9);
    expect(summary.expiredWarranties).toBe(3); // sony, sofá y la de noviembre pasada
  });

  test('con la base vacía devuelve ceros y moneda configurada', async () => {
    const database = new DemoDatabase();
    await new InMemorySettingsRepository(database).save(
      createSettings({
        currency: 'CLP',
        locale: 'es-CL',
        reminderOffsetsDays: [30, 7],
        notificationsEnabled: true,
        theme: 'light',
        expiringThresholdDays: 30,
        defaultWarrantyMonths: 12,
      }),
    );
    const settingsRepository = new InMemorySettingsRepository(database);
    const listPurchaseItems = new ListPurchaseItemsUseCase({
      productRepository: new InMemoryProductRepository(database),
      categoryRepository: new InMemoryCategoryRepository(database),
      storeRepository: new InMemoryStoreRepository(database),
      warrantyRepository: new InMemoryWarrantyRepository(database),
      settingsRepository,
      clock: new FixedClock(DEMO_TODAY),
    });
    const useCase = new GetWarrantyDashboardUseCase({
      listPurchaseItems,
      reminderRepository: new InMemoryReminderRepository(database),
      settingsRepository,
      clock: new FixedClock(DEMO_TODAY),
    });

    const summary = await useCase.execute();

    expect(summary).toEqual({
      totalCount: 0,
      activeCount: 0,
      protectedAmount: createMoney(0, 'CLP'),
      activeWarranties: 0,
      expiringWarranties: 0,
      expiredWarranties: 0,
      expiringThisMonth: 0,
      remindersNext30Days: 0,
      upcoming: [],
    });
  });
});
