import { DemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-database';
import { InMemoryTransactionManager } from '../../../../src/shared/infrastructure/demo/in-memory-transaction-manager';
import { FixedClock } from '../../../../src/shared/infrastructure/demo/fixed-clock';
import { SequentialIdGenerator } from '../../../../src/shared/infrastructure/demo/sequential-id-generator';
import { InMemoryProductRepository } from '../../../../src/products/infrastructure/repositories/in-memory.product-repository';
import { InMemoryCategoryRepository } from '../../../../src/categories/infrastructure/repositories/in-memory.category-repository';
import { InMemoryStoreRepository } from '../../../../src/stores/infrastructure/repositories/in-memory.store-repository';
import { InMemoryWarrantyRepository } from '../../../../src/warranties/infrastructure/repositories/in-memory.warranty-repository';
import { InMemoryReminderRepository } from '../../../../src/reminders/infrastructure/repositories/in-memory.reminder-repository';
import { InMemoryClaimRepository } from '../../../../src/claims/infrastructure/repositories/in-memory.claim-repository';
import { InMemoryAttachmentRepository } from '../../../../src/attachments/infrastructure/repositories/in-memory.attachment-repository';
import { InMemorySettingsRepository } from '../../../../src/settings/infrastructure/repositories/in-memory.settings-repository';
import {
  createCategory,
  type Category,
} from '../../../../src/categories/domain/entities/category.entity';
import { createStore, type Store } from '../../../../src/stores/domain/entities/store.entity';
import {
  createSettings,
  type Settings,
} from '../../../../src/settings/domain/entities/settings.entity';
import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import type { Reminder } from '../../../../src/reminders/domain/entities/reminder.entity';
import type { Claim } from '../../../../src/claims/domain/entities/claim.entity';
import type { Attachment } from '../../../../src/attachments/domain/entities/attachment.entity';
import type { ReminderRepository } from '../../../../src/reminders/domain/repositories/reminder.repository';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import { DeleteProductUseCase } from '../../../../src/products/application/use-cases/delete-product.use-case';
import {
  DEMO_RESTORE_PURCHASES,
  ResetToDemoDataUseCase,
} from '../../../../src/products/application/use-cases/reset-to-demo-data.use-case';

/** Fecha fija de evaluación (la del prototipo de SPEC 11). */
const TODAY = '2026-11-19';

/** Las seis categorías del sistema tal como las deja la migración V4. */
function systemCategories(): readonly Category[] {
  const seed = (
    id: string,
    name: string,
    defaultWarrantyMonths: number,
  ): Category =>
    createCategory({
      id,
      name,
      icon: 'tag',
      color: '#5856D6',
      defaultWarrantyMonths,
      isSystem: true,
      createdAt: '2026-01-01',
    });

  return [
    seed('category-system-electronica', 'Tecnología', 12),
    seed('category-system-hogar', 'Hogar', 12),
    seed('category-system-electrodomesticos', 'Electrodomésticos', 24),
    seed('category-system-vehiculos', 'Herramientas', 24),
    seed('category-system-deportes', 'Deportes', 12),
    seed('category-system-otros', 'Otros', 12),
  ];
}

/** Categoría creada por el usuario: no forma parte del catálogo del sistema. */
function userCategory(): Category {
  return createCategory({
    id: 'category-usuario-jardin',
    name: 'Jardín',
    icon: 'leaf',
    color: '#34C759',
    defaultWarrantyMonths: 6,
    isSystem: false,
    createdAt: '2026-05-05',
  });
}

/** Ajustes del usuario, distintos de los del prototipo. */
function userSettings(): Settings {
  return createSettings({
    currency: 'USD',
    locale: 'en-US',
    reminderOffsetsDays: [3, 14],
    notificationsEnabled: false,
    theme: 'dark',
    expiringThresholdDays: 45,
    defaultWarrantyMonths: 24,
  });
}

/** Envoltorio que falla al guardar recordatorios: para probar el rollback. */
function failingReminderRepository(
  inner: ReminderRepository,
  failure: Error,
): ReminderRepository {
  return {
    findById: (id: string) => inner.findById(id),
    findAll: () => inner.findAll(),
    findByWarrantyId: (warrantyId: string) =>
      inner.findByWarrantyId(warrantyId),
    save: () => Promise.reject(failure),
    delete: (id: string) => inner.delete(id),
  } satisfies ReminderRepository;
}

interface FixtureOptions {
  /** Categorías del sistema que no se siembran (para probar NotFoundError). */
  readonly skipCategoryIds?: readonly string[];
  /** La escritura de recordatorios falla con este error (rollback). */
  readonly reminderSaveFailure?: Error;
}

async function createFixture(options: FixtureOptions = {}) {
  const database = new DemoDatabase();
  const categories = database.collection<Category>('categories');
  for (const category of systemCategories()) {
    if (options.skipCategoryIds?.includes(category.id)) {
      continue;
    }
    categories.set(category.id, category);
  }
  categories.set(userCategory().id, userCategory());

  const settingsRepository = new InMemorySettingsRepository(database);
  await settingsRepository.save(userSettings());

  const transactionManager = new InMemoryTransactionManager(database);
  const productRepository = new InMemoryProductRepository(database);
  const categoryRepository = new InMemoryCategoryRepository(database);
  const storeRepository = new InMemoryStoreRepository(database);
  const warrantyRepository = new InMemoryWarrantyRepository(database);
  const reminderRepository = new InMemoryReminderRepository(database);
  const claimRepository = new InMemoryClaimRepository(database);
  const attachmentRepository = new InMemoryAttachmentRepository(database);

  const deleteProduct = new DeleteProductUseCase({
    productRepository,
    warrantyRepository,
    reminderRepository,
    claimRepository,
    attachmentRepository,
    transactionManager,
  });

  const useCase = new ResetToDemoDataUseCase({
    productRepository,
    categoryRepository,
    storeRepository,
    warrantyRepository,
    reminderRepository: options.reminderSaveFailure
      ? failingReminderRepository(reminderRepository, options.reminderSaveFailure)
      : reminderRepository,
    attachmentRepository,
    deleteProduct,
    transactionManager,
    clock: new FixedClock(TODAY),
    idGenerator: new SequentialIdGenerator('reset'),
  });

  return {
    database,
    settingsRepository,
    productRepository,
    categoryRepository,
    storeRepository,
    warrantyRepository,
    reminderRepository,
    claimRepository,
    attachmentRepository,
    useCase,
  };
}

/** Agregado previo del usuario: producto con todo su árbol de dependencias. */
async function seedUserAggregate(fixture: Awaited<ReturnType<typeof createFixture>>): Promise<void> {
  const product: Product = {
    id: 'product-usuario',
    name: 'Cortacésped del usuario',
    categoryId: 'category-usuario-jardin',
    purchaseDate: '2026-05-10',
    createdAt: '2026-05-10',
    updatedAt: '2026-05-10',
  };
  await fixture.productRepository.save(product);

  const warranty: Warranty = {
    id: 'warranty-usuario',
    productId: 'product-usuario',
    type: 'manufacturer',
    provider: 'Fabricante',
    startDate: '2026-05-10',
    durationMonths: 12,
    endDate: '2027-05-10',
    isArchived: false,
    createdAt: '2026-05-10',
    updatedAt: '2026-05-10',
  };
  await fixture.warrantyRepository.save(warranty);

  const reminder: Reminder = {
    id: 'reminder-usuario',
    warrantyId: 'warranty-usuario',
    offsetDays: 30,
    fireAt: '2027-04-10',
    status: 'scheduled',
    createdAt: '2026-05-10',
  };
  await fixture.reminderRepository.save(reminder);

  const claim: Claim = {
    id: 'claim-usuario',
    warrantyId: 'warranty-usuario',
    issue: 'No enciende',
    status: 'open',
    openedAt: '2026-06-01',
    updatedAt: '2026-06-01',
  };
  await fixture.claimRepository.save(claim);

  const productAttachment: Attachment = {
    id: 'attachment-usuario-producto',
    ownerType: 'product',
    ownerId: 'product-usuario',
    kind: 'receipt',
    fileUri: 'file://docs/usuario.pdf',
    fileName: 'usuario.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 90_000,
    createdAt: '2026-05-10',
  };
  await fixture.attachmentRepository.save(productAttachment);

  const claimAttachment: Attachment = {
    id: 'attachment-usuario-reclamacion',
    ownerType: 'claim',
    ownerId: 'claim-usuario',
    kind: 'photo',
    fileUri: 'file://photos/usuario.jpg',
    fileName: 'usuario.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 120_000,
    createdAt: '2026-06-01',
  };
  await fixture.attachmentRepository.save(claimAttachment);
}

/** Tiendas previas del usuario: una coincide por nombre con una demo. */
async function seedUserStores(fixture: Awaited<ReturnType<typeof createFixture>>): Promise<void> {
  const falabella: Store = createStore({
    id: 'store-usuario-falabella',
    name: 'FALABELLA',
    createdAt: '2026-01-15',
  });
  await fixture.storeRepository.save(falabella);

  const other: Store = createStore({
    id: 'store-usuario-ferreteria',
    name: 'Ferretería del barrio',
    createdAt: '2026-02-02',
  });
  await fixture.storeRepository.save(other);
}

describe('ResetToDemoDataUseCase', () => {
  describe('base vacía', () => {
    test('restaura las ocho compras de ejemplo y devuelve restoredPurchases 8', async () => {
      const fixture = await createFixture();

      const result = await fixture.useCase.execute();

      expect(result).toEqual({ restoredPurchases: 8 });
      expect(await fixture.productRepository.findAll()).toHaveLength(8);
      expect(await fixture.warrantyRepository.findAll()).toHaveLength(10);
      expect(await fixture.reminderRepository.findAll()).toHaveLength(16);
      expect(await fixture.attachmentRepository.findAll()).toHaveLength(6);
      expect(await fixture.storeRepository.findAll()).toHaveLength(8);
    });

    test('los productos coinciden con la tabla del prototipo', async () => {
      const fixture = await createFixture();

      await fixture.useCase.execute();

      const products = await fixture.productRepository.findAll();
      const byName = new Map(products.map((product) => [product.name, product]));

      expect([...byName.keys()].sort()).toEqual(
        DEMO_RESTORE_PURCHASES.map((spec) => spec.productName).sort(),
      );

      const refrigerator = byName.get('Refrigerador Samsung No Frost');
      expect(refrigerator?.categoryId).toBe('category-system-electrodomesticos');
      expect(refrigerator?.purchaseDate).toBe('2024-11-28');
      expect(refrigerator?.purchasePrice).toEqual({
        amountCents: 64_999_000,
        currency: 'CLP',
      });
      expect(refrigerator?.createdAt).toBe(TODAY);
      expect(refrigerator?.updatedAt).toBe(TODAY);
    });

    test('crea la garantía base y la extensión cuando corresponde', async () => {
      const fixture = await createFixture();

      await fixture.useCase.execute();

      const products = await fixture.productRepository.findAll();
      const refrigeratorId = products.find(
        (product) => product.name === 'Refrigerador Samsung No Frost',
      )?.id;
      const bicycleId = products.find(
        (product) => product.name === 'Bicicleta Trek Marlin 5',
      )?.id;

      const refrigeratorWarranties = (await fixture.warrantyRepository.findAll())
        .filter((warranty) => warranty.productId === refrigeratorId)
        .sort((a, b) => a.startDate.localeCompare(b.startDate));
      expect(refrigeratorWarranties).toHaveLength(2);
      expect(refrigeratorWarranties[0]).toMatchObject({
        type: 'manufacturer',
        provider: 'Fabricante',
        startDate: '2024-11-28',
        durationMonths: 12,
        endDate: '2025-11-28',
      });
      expect(refrigeratorWarranties[1]).toMatchObject({
        type: 'extended',
        provider: 'Falabella Extendida',
        startDate: '2025-11-28',
        durationMonths: 12,
        endDate: '2026-11-28',
      });

      const bicycleWarranties = (await fixture.warrantyRepository.findAll())
        .filter((warranty) => warranty.productId === bicycleId)
        .sort((a, b) => a.startDate.localeCompare(b.startDate));
      expect(bicycleWarranties).toHaveLength(2);
      expect(bicycleWarranties[1]).toMatchObject({
        type: 'store',
        provider: 'Trek Store',
        startDate: '2027-04-10',
        endDate: '2028-04-10',
      });

      // Las compras sin extensión tienen una única garantía.
      const sofaId = products.find(
        (product) => product.name === 'Sofá modular 3 cuerpos',
      )?.id;
      const sofaWarranties = (await fixture.warrantyRepository.findAll()).filter(
        (warranty) => warranty.productId === sofaId,
      );
      expect(sofaWarranties).toHaveLength(1);
    });

    test('siembra dos recordatorios [30, 7] sobre la última garantía de cada compra', async () => {
      const fixture = await createFixture();

      await fixture.useCase.execute();

      const reminders = await fixture.reminderRepository.findAll();
      const byWarranty = new Map<string, readonly Reminder[]>();
      for (const reminder of reminders) {
        const group = byWarranty.get(reminder.warrantyId) ?? [];
        byWarranty.set(reminder.warrantyId, [...group, reminder]);
      }

      // 8 compras × 2 offsets, cada grupo colgado de UNA garantía.
      expect(byWarranty.size).toBe(8);
      for (const group of byWarranty.values()) {
        expect(
          group.map((reminder) => reminder.offsetDays).sort((a, b) => a - b),
        ).toEqual([7, 30]);
      }

      // Regla del seed: fireAt <= TODAY se siembra como enviado.
      const sent = reminders.filter((reminder) => reminder.status === 'sent');
      const scheduled = reminders.filter(
        (reminder) => reminder.status === 'scheduled',
      );
      expect(sent).toHaveLength(6);
      expect(scheduled).toHaveLength(10);

      const products = await fixture.productRepository.findAll();
      const refrigeratorId = products.find(
        (product) => product.name === 'Refrigerador Samsung No Frost',
      )?.id;
      const extension = (await fixture.warrantyRepository.findAll()).find(
        (warranty) =>
          warranty.productId === refrigeratorId && warranty.type === 'extended',
      );
      const refrigeratorReminders = reminders.filter(
        (reminder) => reminder.warrantyId === extension?.id,
      );
      expect(refrigeratorReminders.map((reminder) => reminder.fireAt).sort()).toEqual(
        ['2026-10-29', '2026-11-21'],
      );
    });

    test('crea el recibo simulado solo cuando la compra lo indica', async () => {
      const fixture = await createFixture();

      await fixture.useCase.execute();

      const attachments = await fixture.attachmentRepository.findAll();
      expect(attachments).toHaveLength(6);
      attachments.forEach((attachment) => {
        expect(attachment.ownerType).toBe('product');
        expect(attachment.kind).toBe('receipt');
        expect(attachment.mimeType).toBe('image/jpeg');
        expect(attachment.fileName).toMatch(/^recibo-demo-\d\.jpg$/);
      });

      const products = await fixture.productRepository.findAll();
      const refrigeratorId = products.find(
        (product) => product.name === 'Refrigerador Samsung No Frost',
      )?.id;
      expect(
        attachments.some(
          (attachment) =>
            attachment.ownerId === refrigeratorId &&
            attachment.fileName === 'recibo-demo-1.jpg',
        ),
      ).toBe(true);

      const washerId = products.find(
        (product) => product.name === 'Lavadora LG 9 kg',
      )?.id;
      expect(
        attachments.some((attachment) => attachment.ownerId === washerId),
      ).toBe(false);
    });
  });

  describe('base con datos', () => {
    test('elimina los agregados existentes con la cascada completa y restaura', async () => {
      const fixture = await createFixture();
      await seedUserAggregate(fixture);
      await seedUserStores(fixture);

      const result = await fixture.useCase.execute();

      expect(result).toEqual({ restoredPurchases: 8 });

      // El agregado del usuario desapareció por completo.
      expect(
        (await fixture.productRepository.findAll()).some(
          (product) => product.id === 'product-usuario',
        ),
      ).toBe(false);
      expect(
        (await fixture.warrantyRepository.findAll()).some(
          (warranty) => warranty.id === 'warranty-usuario',
        ),
      ).toBe(false);
      expect(
        (await fixture.reminderRepository.findAll()).some(
          (reminder) => reminder.id === 'reminder-usuario',
        ),
      ).toBe(false);
      expect(
        (await fixture.claimRepository.findAll()).some(
          (claim) => claim.id === 'claim-usuario',
        ),
      ).toBe(false);
      expect(
        (await fixture.attachmentRepository.findAll()).some((attachment) =>
          attachment.id.startsWith('attachment-usuario'),
        ),
      ).toBe(false);

      // Quedan exactamente las ocho compras de ejemplo.
      expect(await fixture.productRepository.findAll()).toHaveLength(8);
      expect(await fixture.warrantyRepository.findAll()).toHaveLength(10);
      expect(await fixture.reminderRepository.findAll()).toHaveLength(16);
      expect(await fixture.claimRepository.findAll()).toHaveLength(0);
    });

    test('reutiliza tiendas por nombre normalizado y conserva las existentes', async () => {
      const fixture = await createFixture();
      await seedUserStores(fixture);

      await fixture.useCase.execute();

      const stores = await fixture.storeRepository.findAll();
      // La 'FALABELLA' del usuario se reutilizó (no se crea otra) y la
      // tienda sin correspondencia demo sigue presente.
      expect(stores).toHaveLength(9);
      expect(
        stores.some((store) => store.id === 'store-usuario-falabella'),
      ).toBe(true);
      expect(
        stores.some((store) => store.id === 'store-usuario-ferreteria'),
      ).toBe(true);
      expect(
        stores.filter((store) => store.name.toLowerCase() === 'falabella'),
      ).toHaveLength(1);

      const products = await fixture.productRepository.findAll();
      const refrigerator = products.find(
        (product) => product.name === 'Refrigerador Samsung No Frost',
      );
      expect(refrigerator?.storeId).toBe('store-usuario-falabella');
    });

    test('no modifica categorías ni ajustes', async () => {
      const fixture = await createFixture();
      const categoriesBefore = await fixture.categoryRepository.findAll();
      const settingsBefore = await fixture.settingsRepository.get();

      await fixture.useCase.execute();

      expect(await fixture.categoryRepository.findAll()).toEqual(
        categoriesBefore,
      );
      expect(await fixture.settingsRepository.get()).toEqual(settingsBefore);
      expect(await fixture.settingsRepository.get()).toEqual(userSettings());
    });
  });

  describe('errores y rollback', () => {
    test('falla con NotFoundError si falta una categoría del sistema y no toca la base', async () => {
      const fixture = await createFixture({
        skipCategoryIds: ['category-system-deportes'],
      });
      await seedUserAggregate(fixture);

      await expect(fixture.useCase.execute()).rejects.toBeInstanceOf(
        NotFoundError,
      );

      // Falla rápido: la validación ocurre antes de borrar o insertar.
      expect(await fixture.productRepository.findAll()).toHaveLength(1);
      expect(await fixture.warrantyRepository.findAll()).toHaveLength(1);
      expect(await fixture.storeRepository.findAll()).toHaveLength(0);
    });

    test('revierte todo si una escritura falla a mitad de la restauración', async () => {
      const failure = new Error('SQLITE_CONSTRAINT: fallo simulado');
      const failingFixture = await createFixture({ reminderSaveFailure: failure });
      await seedUserAggregate(failingFixture);
      await seedUserStores(failingFixture);

      await expect(failingFixture.useCase.execute()).rejects.toBe(failure);

      // El agregado del usuario queda intacto y no hay filas de ejemplo.
      expect(
        (await failingFixture.productRepository.findAll()).map(
          (product) => product.id,
        ),
      ).toEqual(['product-usuario']);
      expect(
        (await failingFixture.warrantyRepository.findAll()).map(
          (warranty) => warranty.id,
        ),
      ).toEqual(['warranty-usuario']);
      expect(
        (await failingFixture.attachmentRepository.findAll()).map(
          (attachment) => attachment.id,
        ),
      ).toEqual([
        'attachment-usuario-producto',
        'attachment-usuario-reclamacion',
      ]);
      // Ni siquiera la tienda de la primera compra (creada antes del fallo)
      // sobrevivió al rollback.
      expect(await failingFixture.storeRepository.findAll()).toHaveLength(2);
      expect(
        (await failingFixture.storeRepository.findAll()).map(
          (store) => store.id,
        ),
      ).toEqual(['store-usuario-falabella', 'store-usuario-ferreteria']);
    });
  });
});
