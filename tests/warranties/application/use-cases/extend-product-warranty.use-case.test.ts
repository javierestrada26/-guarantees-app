import { DemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-database';
import { seedDemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-seed';
import { FixedClock, DEMO_TODAY } from '../../../../src/shared/infrastructure/demo/fixed-clock';
import { SequentialIdGenerator } from '../../../../src/shared/infrastructure/demo/sequential-id-generator';
import { InMemoryTransactionManager } from '../../../../src/shared/infrastructure/demo/in-memory-transaction-manager';
import { InMemoryProductRepository } from '../../../../src/products/infrastructure/repositories/in-memory.product-repository';
import { InMemoryStoreRepository } from '../../../../src/stores/infrastructure/repositories/in-memory.store-repository';
import { InMemoryWarrantyRepository } from '../../../../src/warranties/infrastructure/repositories/in-memory.warranty-repository';
import { createProduct } from '../../../../src/products/domain/entities/product.entity';
import type { TransactionManager } from '../../../../src/shared/application/ports/transaction-manager';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import { ConflictError } from '../../../../src/shared/application/errors/application.errors';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import {
  ExtendProductWarrantyUseCase,
  type ExtendWarrantyInput,
} from '../../../../src/warranties/application/use-cases/extend-product-warranty.use-case';

async function createFixture(options: { transactionManager?: TransactionManager } = {}) {
  const database = new DemoDatabase();
  seedDemoDatabase(database);

  const transactionManager =
    options.transactionManager ?? new InMemoryTransactionManager(database);
  const warrantyRepository = new InMemoryWarrantyRepository(database);
  const useCase = new ExtendProductWarrantyUseCase({
    productRepository: new InMemoryProductRepository(database),
    warrantyRepository,
    storeRepository: new InMemoryStoreRepository(database),
    clock: new FixedClock(DEMO_TODAY),
    idGenerator: new SequentialIdGenerator('ext'),
    transactionManager,
  });

  return { database, warrantyRepository, useCase };
}

function input(overrides: Partial<ExtendWarrantyInput> = {}): ExtendWarrantyInput {
  return {
    productId: 'product-demo-6',
    kind: 'store',
    months: 6,
    ...overrides,
  };
}

describe('ExtendProductWarrantyUseCase', () => {
  test('meses extra: arranca donde termina la última garantía y usa la tienda como proveedor', async () => {
    const { warrantyRepository, useCase } = await createFixture();

    const warranty = await useCase.execute(input());

    // La bici termina en 2028-04-10 (base + 12 meses extra del seed).
    expect(warranty).toMatchObject({
      id: 'ext-1',
      productId: 'product-demo-6',
      type: 'store',
      provider: 'Trek Store',
      startDate: '2028-04-10',
      endDate: '2028-10-10',
      durationMonths: 6,
      isArchived: false,
      createdAt: DEMO_TODAY,
      updatedAt: DEMO_TODAY,
    });
    expect(await warrantyRepository.findById('ext-1')).toEqual(warranty);
  });

  test('segunda póliza: exige proveedor y arranca en el fin de la cobertura actual', async () => {
    const { warrantyRepository, useCase } = await createFixture();

    const warranty = await useCase.execute(
      input({ productId: 'product-demo-2', kind: 'extended', months: 12, provider: 'AppleCare+' }),
    );

    // El MacBook termina el 2026-12-10.
    expect(warranty).toMatchObject({
      type: 'extended',
      provider: 'AppleCare+',
      startDate: '2026-12-10',
      endDate: '2027-12-10',
    });
    expect(await warrantyRepository.findById(warranty.id)).toEqual(warranty);
  });

  test('no permite una segunda póliza si ya existe una', async () => {
    const { useCase } = await createFixture();

    let thrown: unknown;
    try {
      await useCase.execute(
        input({ productId: 'product-demo-1', kind: 'extended', months: 12, provider: 'Otra' }),
      );
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ConflictError);
    expect((thrown as Error).message).toBe('Solo se permite una segunda póliza por compra.');
  });

  test.each([
    { provider: undefined, case: 'sin proveedor' },
    { provider: '   ', case: 'proveedor en blanco' },
  ])('póliza sin proveedor: DomainValidationError ($case)', async ({ provider }) => {
    const { useCase } = await createFixture();

    let thrown: unknown;
    try {
      await useCase.execute(
        input({ productId: 'product-demo-2', kind: 'extended', months: 12, provider }),
      );
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('provider');
  });

  test('lanza NotFoundError si el producto no existe', async () => {
    const { useCase } = await createFixture();

    let thrown: unknown;
    try {
      await useCase.execute(input({ productId: 'product-inexistente' }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Product');
  });

  test('rechaza meses inválidos sin escribir nada', async () => {
    const { warrantyRepository, useCase } = await createFixture();

    await expect(useCase.execute(input({ months: 0 }))).rejects.toBeInstanceOf(
      DomainValidationError,
    );
    await expect(useCase.execute(input({ months: 241 }))).rejects.toBeInstanceOf(
      DomainValidationError,
    );
    await expect(useCase.execute(input({ months: 2.5 }))).rejects.toBeInstanceOf(
      DomainValidationError,
    );

    // El seed dejo 10 garantías; ninguna extensión quedó aplicada.
    expect(await warrantyRepository.findAll()).toHaveLength(10);
  });

  test('un producto sin garantías es un conflicto de estado', async () => {
    const { database, useCase } = await createFixture();
    const stray = createProduct({
      id: 'product-sin-garantia',
      name: 'Compra sin garantía',
      categoryId: 'category-demo-otros',
      purchaseDate: DEMO_TODAY,
      createdAt: DEMO_TODAY,
      updatedAt: DEMO_TODAY,
    });
    database.collection('products').set(stray.id, stray);

    await expect(useCase.execute(input({ productId: stray.id }))).rejects.toThrow(
      'El producto no tiene garantías que extender.',
    );
  });

  test('delega la atomicidad al TransactionManager', async () => {
    const runInTransaction = jest.fn((operation: () => Promise<unknown>) => operation());
    const transactionManager: TransactionManager = {
      runInTransaction: <T>(operation: () => Promise<T>) =>
        runInTransaction(operation as () => Promise<unknown>) as Promise<T>,
    };
    const { useCase } = await createFixture({ transactionManager });

    await useCase.execute(input());

    expect(runInTransaction).toHaveBeenCalledTimes(1);
  });
});
