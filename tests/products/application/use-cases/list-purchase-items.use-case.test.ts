import { DemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-database';
import { seedDemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-seed';
import { FixedClock, DEMO_TODAY } from '../../../../src/shared/infrastructure/demo/fixed-clock';
import { InMemoryProductRepository } from '../../../../src/products/infrastructure/repositories/in-memory.product-repository';
import { InMemoryCategoryRepository } from '../../../../src/categories/infrastructure/repositories/in-memory.category-repository';
import { InMemoryStoreRepository } from '../../../../src/stores/infrastructure/repositories/in-memory.store-repository';
import { InMemoryWarrantyRepository } from '../../../../src/warranties/infrastructure/repositories/in-memory.warranty-repository';
import { InMemorySettingsRepository } from '../../../../src/settings/infrastructure/repositories/in-memory.settings-repository';
import { createProduct } from '../../../../src/products/domain/entities/product.entity';
import { createSettings } from '../../../../src/settings/domain/entities/settings.entity';
import {
  ListPurchaseItemsUseCase,
  type PurchaseItem,
} from '../../../../src/products/application/use-cases/list-purchase-items.use-case';

async function createFixture() {
  const database = new DemoDatabase();
  seedDemoDatabase(database);

  const useCase = new ListPurchaseItemsUseCase({
    productRepository: new InMemoryProductRepository(database),
    categoryRepository: new InMemoryCategoryRepository(database),
    storeRepository: new InMemoryStoreRepository(database),
    warrantyRepository: new InMemoryWarrantyRepository(database),
    settingsRepository: new InMemorySettingsRepository(database),
    clock: new FixedClock(DEMO_TODAY),
  });

  return { database, useCase };
}

function summary(item: PurchaseItem): {
  id: string;
  status: string;
  daysLeft: number;
} {
  return { id: item.product.id, status: item.status, daysLeft: item.daysLeft };
}

describe('ListPurchaseItemsUseCase', () => {
  test('devuelve las ocho compras con su contexto y estado derivado', async () => {
    const { useCase } = await createFixture();

    const items = await useCase.execute();

    expect(items.map(summary)).toEqual([
      { id: 'product-demo-1', status: 'expiring', daysLeft: 9 },
      { id: 'product-demo-2', status: 'expiring', daysLeft: 21 },
      { id: 'product-demo-3', status: 'active', daysLeft: 57 },
      { id: 'product-demo-4', status: 'active', daysLeft: 116 },
      { id: 'product-demo-6', status: 'active', daysLeft: 508 },
      { id: 'product-demo-5', status: 'active', daysLeft: 652 },
      { id: 'product-demo-7', status: 'expired', daysLeft: -169 },
      { id: 'product-demo-8', status: 'expired', daysLeft: -91 },
    ]);

    const refri = items[0]!;
    expect(refri.product.name).toBe('Refrigerador Samsung No Frost');
    expect(refri.store?.name).toBe('Falabella');
    expect(refri.category.name).toBe('Electrodomésticos');
    // La garantía que representa la compra es la de mayor endDate (la póliza).
    expect(refri.warranty.id).toBe('warranty-demo-1-ext');
    expect(refri.warranty.endDate).toBe('2026-11-28');
  });

  test('filtra por texto contra producto o tienda, sin mayúsculas', async () => {
    const { useCase } = await createFixture();

    expect((await useCase.execute({ query: 'lavadora' })).map((i) => i.product.id)).toEqual([
      'product-demo-4',
    ]);
    expect((await useCase.execute({ query: 'PARIS' })).map((i) => i.product.id)).toEqual([
      'product-demo-7',
    ]);
    expect((await useCase.execute({ query: '  SAMSUNG ' })).map((i) => i.product.id)).toEqual([
      'product-demo-1',
    ]);
    expect(await useCase.execute({ query: 'nada-coincide' })).toEqual([]);
  });

  test('filtra por categoría y por tienda', async () => {
    const { useCase } = await createFixture();

    const electro = await useCase.execute({ categoryId: 'category-demo-electrodomesticos' });
    expect(electro.map((i) => i.product.id)).toEqual(['product-demo-1', 'product-demo-4']);

    const paris = await useCase.execute({ storeId: 'store-demo-paris' });
    expect(paris.map((i) => i.product.id)).toEqual(['product-demo-7']);
  });

  test('filtra por estado calculado', async () => {
    const { useCase } = await createFixture();

    expect((await useCase.execute({ status: 'expired' })).map((i) => i.product.id)).toEqual([
      'product-demo-7',
      'product-demo-8',
    ]);
    expect((await useCase.execute({ status: 'expiring' })).map((i) => i.product.id)).toEqual([
      'product-demo-1',
      'product-demo-2',
    ]);
    expect((await useCase.execute({ status: 'active' })).map((i) => i.product.id)).toEqual([
      'product-demo-3',
      'product-demo-4',
      'product-demo-6',
      'product-demo-5',
    ]);
    expect((await useCase.execute({ status: 'all' }))).toHaveLength(8);
  });

  test('combina filtros y devuelve vacío cuando nada coincide', async () => {
    const { useCase } = await createFixture();

    const found = await useCase.execute({
      categoryId: 'category-demo-tecnologia',
      status: 'expired',
    });
    expect(found.map((i) => i.product.id)).toEqual(['product-demo-7']);

    expect(
      await useCase.execute({ storeId: 'store-demo-homy', status: 'active' }),
    ).toEqual([]);
  });

  test('omite los productos sin garantía', async () => {
    const { database, useCase } = await createFixture();
    const stray = createProduct({
      id: 'product-sin-garantia',
      name: 'Producto huérfano',
      categoryId: 'category-demo-otros',
      purchaseDate: DEMO_TODAY,
      createdAt: DEMO_TODAY,
      updatedAt: DEMO_TODAY,
    });
    database.collection('products').set(stray.id, stray);

    const items = await useCase.execute();

    expect(items).toHaveLength(8);
    expect(items.some((i) => i.product.id === 'product-sin-garantia')).toBe(false);
  });

  test('el umbral de ajustes participa en el estado derivado', async () => {
    const { database, useCase } = await createFixture();
    await new InMemorySettingsRepository(database).save(
      createSettings({
        currency: 'CLP',
        locale: 'es-CL',
        reminderOffsetsDays: [30, 7],
        notificationsEnabled: true,
        theme: 'light',
        expiringThresholdDays: 0,
        defaultWarrantyMonths: 12,
      }),
    );

    const items = await useCase.execute();

    expect(items.filter((i) => i.status === 'expiring')).toEqual([]);
    expect(items.filter((i) => i.status === 'active')).toHaveLength(6);
    expect(items.filter((i) => i.status === 'expired')).toHaveLength(2);
  });
});
