import {
  FakeAttachmentRepository,
  FakeCategoryRepository,
  FakeDatabase,
  FakeProductRepository,
  FakeReminderRepository,
  FakeSettingsRepository,
  FakeStoreRepository,
  FakeWarrantyRepository,
  fixedClock,
} from '../../../helpers/fake-persistence';
import { DEMO_TODAY, seedDemoScenario } from '../../../helpers/demo-scenario';
import { createProduct } from '../../../../src/products/domain/entities/product.entity';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import { GetPurchaseDetailsUseCase } from '../../../../src/products/application/use-cases/get-purchase-details.use-case';

async function createFixture() {
  const database = new FakeDatabase();
  seedDemoScenario(database);

  const useCase = new GetPurchaseDetailsUseCase({
    productRepository: new FakeProductRepository(database),
    categoryRepository: new FakeCategoryRepository(database),
    storeRepository: new FakeStoreRepository(database),
    warrantyRepository: new FakeWarrantyRepository(database),
    reminderRepository: new FakeReminderRepository(database),
    attachmentRepository: new FakeAttachmentRepository(database),
    settingsRepository: new FakeSettingsRepository(database),
    clock: fixedClock(DEMO_TODAY),
  });

  return { database, useCase };
}

describe('GetPurchaseDetailsUseCase', () => {
  test('devuelve el detalle completo del refrigerador con garantías ordenadas por inicio', async () => {
    const { useCase } = await createFixture();

    const details = await useCase.execute('product-demo-1');

    expect(details.product.name).toBe('Refrigerador Samsung No Frost');
    expect(details.store?.name).toBe('Falabella');
    expect(details.category.name).toBe('Electrodomésticos');
    expect(details.today).toBe(DEMO_TODAY);
    expect(details.expiringThresholdDays).toBe(30);

    expect(details.warranties.map((w) => w.id)).toEqual([
      'warranty-demo-1-base',
      'warranty-demo-1-ext',
    ]);
    expect(details.warranties.map((w) => w.startDate)).toEqual(['2024-11-28', '2025-11-28']);

    // Recordatorios de la cadena, 30 antes que 7.
    expect(details.reminders.map((r) => r.offsetDays)).toEqual([30, 7]);
    expect(details.reminders[0]).toMatchObject({ fireAt: '2026-10-29', status: 'sent' });
    expect(details.reminders[1]).toMatchObject({ fireAt: '2026-11-21', status: 'scheduled' });

    expect(details.receipt).toMatchObject({
      kind: 'receipt',
      fileUri: 'demo://receipts/product-demo-1.jpg',
      fileName: 'recibo-product-demo-1.jpg',
      sizeBytes: 204800,
    });
  });

  test('devuelve receipt null cuando la compra no tiene recibo', async () => {
    const { useCase } = await createFixture();

    const details = await useCase.execute('product-demo-4');

    expect(details.receipt).toBeNull();
    expect(details.product.name).toBe('Lavadora LG 9 kg');
    expect(details.reminders.map((r) => r.offsetDays)).toEqual([30, 7]);
  });

  test('lanza NotFoundError si el producto no existe', async () => {
    const { useCase } = await createFixture();

    let thrown: unknown;
    try {
      await useCase.execute('product-inexistente');
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Product');
    expect((thrown as NotFoundError).id).toBe('product-inexistente');
  });

  test('devuelve store null para un producto sin tienda', async () => {
    const { database, useCase } = await createFixture();
    const stray = createProduct({
      id: 'product-sin-tienda',
      name: 'Compra sin tienda',
      categoryId: 'category-demo-otros',
      purchaseDate: DEMO_TODAY,
      createdAt: DEMO_TODAY,
      updatedAt: DEMO_TODAY,
    });
    database.collection('products').set(stray.id, stray);

    const details = await useCase.execute('product-sin-tienda');

    expect(details.store).toBeNull();
    expect(details.product.id).toBe('product-sin-tienda');
  });

  test('defensivo: categoría irresoluble lanza NotFoundError', async () => {
    const { database, useCase } = await createFixture();
    // El dominio impide borrar categorías en uso; esto solo simula datos
    // corruptos para fijar el comportamiento del caso de uso.
    database.collection('categories').delete('category-demo-hogar');

    let thrown: unknown;
    try {
      await useCase.execute('product-demo-8');
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Category');
    expect((thrown as NotFoundError).id).toBe('category-demo-hogar');
  });
});
