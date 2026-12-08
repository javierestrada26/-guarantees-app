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
} from '../../../helpers/fake-persistence';
import type { BackupDocumentV1 } from '../../../../src/backups/application/use-cases/create-backup.use-case';
import type { BackupFileGateway } from '../../../../src/backups/application/ports/backup-file-gateway';
import { RestoreBackupUseCase } from '../../../../src/backups/application/use-cases/restore-backup.use-case';
import { BackupFileInvalidError } from '../../../../src/shared/application/errors/application.errors';
import type { Category } from '../../../../src/categories/domain/entities/category.entity';
import type { Store } from '../../../../src/stores/domain/entities/store.entity';
import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import type { Reminder } from '../../../../src/reminders/domain/entities/reminder.entity';
import type { Claim } from '../../../../src/claims/domain/entities/claim.entity';
import type { Attachment } from '../../../../src/attachments/domain/entities/attachment.entity';
import type { Settings } from '../../../../src/settings/domain/entities/settings.entity';

/**
 * Suite de restauración de respaldos (SPEC 13), con dobles del gateway:
 * reemplazo transaccional, conservación de ids y fileUri, validación
 * canónica antes de tocar la base y rechazo honesto de archivos no
 * válidos.
 */

/** Ajustes distintos a los por defecto: probar el reemplazo. */
function restoreSettings(): Settings {
  return {
    currency: 'MXN',
    locale: 'es-MX',
    reminderOffsetsDays: [15, 3],
    notificationsEnabled: false,
    theme: 'dark',
    expiringThresholdDays: 21,
    defaultWarrantyMonths: 6,
  };
}

/** Documento completo y canónicamente válido. */
function validDocument(): BackupDocumentV1 {
  return {
    version: 1,
    exportedAt: '2026-12-01',
    categories: [
      {
        id: 'category-restore-electro',
        name: 'Electrodomésticos',
        icon: 'plug',
        color: '#34C759',
        defaultWarrantyMonths: 12,
        isSystem: false,
        createdAt: '2026-01-05',
      },
    ] satisfies Category[],
    stores: [
      { id: 'store-restore-falabella', name: 'Falabella', createdAt: '2026-01-05' },
    ] satisfies Store[],
    products: [
      {
        id: 'product-restore-1',
        name: 'Hervidor Restaurado',
        categoryId: 'category-restore-electro',
        storeId: 'store-restore-falabella',
        purchaseDate: '2026-10-01',
        purchasePrice: { amountCents: 1_000_000, currency: 'CLP' },
        createdAt: '2026-10-01',
        updatedAt: '2026-10-01',
      },
    ] satisfies Product[],
    warranties: [
      {
        id: 'warranty-restore-1',
        productId: 'product-restore-1',
        type: 'manufacturer',
        provider: 'Fabricante',
        startDate: '2026-10-01',
        durationMonths: 12,
        endDate: '2027-10-01',
        isArchived: false,
        createdAt: '2026-10-01',
        updatedAt: '2026-10-01',
      },
    ] satisfies Warranty[],
    reminders: [
      {
        id: 'reminder-restore-1',
        warrantyId: 'warranty-restore-1',
        offsetDays: 30,
        fireAt: '2027-09-01',
        notificationId: 'notification-restore-1',
        status: 'scheduled',
        createdAt: '2026-10-01',
      },
    ] satisfies Reminder[],
    claims: [
      {
        id: 'claim-restore-open',
        warrantyId: 'warranty-restore-1',
        issue: 'No enciende',
        status: 'open',
        openedAt: '2026-10-10',
        updatedAt: '2026-10-10',
      },
      {
        id: 'claim-restore-resolved',
        warrantyId: 'warranty-restore-1',
        issue: 'Ruido excesivo',
        status: 'resolved',
        openedAt: '2026-10-12',
        resolvedAt: '2026-10-20',
        resolution: 'Reemplazado por la tienda',
        updatedAt: '2026-10-20',
      },
    ] satisfies Claim[],
    attachments: [
      {
        id: 'attachment-restore-1',
        ownerType: 'product',
        ownerId: 'product-restore-1',
        kind: 'receipt',
        // fileUri ajeno: se conserva tal cual aunque el archivo no exista.
        fileUri: 'web-file://dispositivo-original/recibo.jpg',
        fileName: 'recibo-original.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 1_234,
        createdAt: '2026-10-01',
      },
    ] satisfies Attachment[],
    settings: restoreSettings(),
  };
}

/** Siembra datos ACTUALES distintos, para probar que se reemplazan. */
function seedCurrentData(database: FakeDatabase): void {
  database.collection<Category>('categories').set('category-actual', {
    id: 'category-actual',
    name: 'Actual',
    icon: 'tray',
    color: '#5856D6',
    defaultWarrantyMonths: 6,
    isSystem: false,
    createdAt: '2026-02-02',
  });
  database.collection<Store>('stores').set('store-actual', {
    id: 'store-actual',
    name: 'Actual',
    createdAt: '2026-02-02',
  });
  database.collection<Product>('products').set('product-actual', {
    id: 'product-actual',
    name: 'Compra actual',
    categoryId: 'category-actual',
    storeId: 'store-actual',
    purchaseDate: '2026-03-03',
    createdAt: '2026-03-03',
    updatedAt: '2026-03-03',
  });
  database.collection<Warranty>('warranties').set('warranty-actual', {
    id: 'warranty-actual',
    productId: 'product-actual',
    type: 'manufacturer',
    provider: 'Fabricante',
    startDate: '2026-03-03',
    durationMonths: 6,
    endDate: '2026-09-03',
    isArchived: false,
    createdAt: '2026-03-03',
    updatedAt: '2026-03-03',
  });
  database.collection<Reminder>('reminders').set('reminder-actual', {
    id: 'reminder-actual',
    warrantyId: 'warranty-actual',
    offsetDays: 7,
    fireAt: '2026-08-27',
    status: 'cancelled',
    createdAt: '2026-03-03',
  });
  database.collection<Attachment>('attachments').set('attachment-actual', {
    id: 'attachment-actual',
    ownerType: 'product',
    ownerId: 'product-actual',
    kind: 'receipt',
    fileUri: 'demo://receipts/product-actual.jpg',
    fileName: 'recibo-actual.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 100,
    createdAt: '2026-03-03',
  });
}

function createFixture(load: BackupFileGateway['load']) {
  const database = new FakeDatabase();
  seedCurrentData(database);
  const gateway: BackupFileGateway = { save: jest.fn(), load };

  const useCase = new RestoreBackupUseCase({
    categoryRepository: new FakeCategoryRepository(database),
    storeRepository: new FakeStoreRepository(database),
    productRepository: new FakeProductRepository(database),
    warrantyRepository: new FakeWarrantyRepository(database),
    reminderRepository: new FakeReminderRepository(database),
    claimRepository: new FakeClaimRepository(database),
    attachmentRepository: new FakeAttachmentRepository(database),
    settingsRepository: new FakeSettingsRepository(database),
    backupFileGateway: gateway,
    transactionManager: new FakeTransactionManager(database),
  });

  return { database, useCase };
}

/** Todos los ids de la siembra actual: deben desaparecer al restaurar. */
const CURRENT_IDS = [
  ['products', 'product-actual'],
  ['warranties', 'warranty-actual'],
  ['reminders', 'reminder-actual'],
  ['attachments', 'attachment-actual'],
  ['stores', 'store-actual'],
  ['categories', 'category-actual'],
] as const;

describe('RestoreBackupUseCase (SPEC 13)', () => {
  test('restaura el documento: reemplaza todo, conserva ids y fileUri, devuelve el conteo', async () => {
    const document = validDocument();
    const { database, useCase } = createFixture(jest.fn().mockResolvedValue(document));

    const result = await useCase.execute();

    expect(result).toEqual({ restored: true, purchasesCount: 1 });

    // Los datos actuales desaparecen por completo.
    for (const [collection, id] of CURRENT_IDS) {
      expect(database.collection(collection).get(id)).toBeUndefined();
    }

    // El documento restaurado queda exactamente como vino: ids y fileUri
    // originales, settings reemplazados.
    const products = await new FakeProductRepository(database).findAll();
    expect(products.map((product) => product.id)).toEqual(['product-restore-1']);
    const warranties = await new FakeWarrantyRepository(database).findAll();
    expect(warranties.map((warranty) => warranty.id)).toEqual(['warranty-restore-1']);
    const reminders = await new FakeReminderRepository(database).findAll();
    expect(reminders).toHaveLength(1);
    expect(reminders[0]).toMatchObject({
      id: 'reminder-restore-1',
      notificationId: 'notification-restore-1',
      fireAt: '2027-09-01',
    });
    const attachments = await new FakeAttachmentRepository(database).findAll();
    expect(attachments[0]).toMatchObject({
      id: 'attachment-restore-1',
      fileUri: 'web-file://dispositivo-original/recibo.jpg',
      fileName: 'recibo-original.jpg',
    });
    // Las reclamaciones conservan su ciclo: una abierta y una resuelta.
    const claims = await new FakeClaimRepository(database).findAll();
    expect(claims).toHaveLength(2);
    expect(claims.find((claim) => claim.id === 'claim-restore-resolved')).toMatchObject({
      status: 'resolved',
      resolvedAt: '2026-10-20',
      resolution: 'Reemplazado por la tienda',
    });
    // Los ajustes se reemplazan por los del respaldo.
    const settings = await new FakeSettingsRepository(database).get();
    expect(settings).toMatchObject(restoreSettings());
  });

  test('un gateway que devuelve null (usuario canceló) no cambia nada', async () => {
    const { database, useCase } = createFixture(jest.fn().mockResolvedValue(null));

    const result = await useCase.execute();

    expect(result).toEqual({ restored: false, purchasesCount: 0 });
    expect(database.collection('products').get('product-actual')).toBeDefined();
    expect(database.collection('categories').get('category-actual')).toBeDefined();
  });

  test('un JSON ilegible lanza BackupFileInvalidError sin tocar la base', async () => {
    const { database, useCase } = createFixture(
      jest.fn().mockRejectedValue(new SyntaxError('Unexpected token')),
    );

    await expect(useCase.execute()).rejects.toBeInstanceOf(BackupFileInvalidError);
    await expect(useCase.execute()).rejects.toThrow('Archivo JSON no válido');
    expect(database.collection('products').get('product-actual')).toBeDefined();
  });

  test('una versión distinta de 1 es rechazada sin tocar la base', async () => {
    const { database, useCase } = createFixture(
      jest.fn().mockResolvedValue({ ...validDocument(), version: 2 }),
    );

    await expect(useCase.execute()).rejects.toBeInstanceOf(BackupFileInvalidError);
    expect(database.collection('products').get('product-actual')).toBeDefined();
  });

  test('una entidad inválida rechaza el documento ANTES de borrar nada', async () => {
    const base = validDocument();
    // offsetDays inválido: la factoría canónica lo rechaza.
    const document: BackupDocumentV1 = {
      ...base,
      reminders: [{ ...base.reminders[0]!, offsetDays: 0 }],
    };
    const { database, useCase } = createFixture(jest.fn().mockResolvedValue(document));

    await expect(useCase.execute()).rejects.toBeInstanceOf(BackupFileInvalidError);
    // La validación es previa al borrado: los datos actuales siguen.
    for (const [collection, id] of CURRENT_IDS) {
      expect(database.collection(collection).get(id)).toBeDefined();
    }
  });

  test('un aviso huérfano (sin su garantía) rechaza el documento', async () => {
    const base = validDocument();
    const document: BackupDocumentV1 = {
      ...base,
      reminders: [{ ...base.reminders[0]!, warrantyId: 'warranty-inexistente' }],
    };
    const { database, useCase } = createFixture(jest.fn().mockResolvedValue(document));

    await expect(useCase.execute()).rejects.toBeInstanceOf(BackupFileInvalidError);
    expect(database.collection('products').get('product-actual')).toBeDefined();
  });

  test('una reclamación resuelta sin fecha de cierre rechaza el documento', async () => {
    const base = validDocument();
    const document: BackupDocumentV1 = {
      ...base,
      claims: [
        base.claims[0]!,
        { ...base.claims[1]!, resolvedAt: undefined },
      ],
    };
    const { database, useCase } = createFixture(jest.fn().mockResolvedValue(document));

    await expect(useCase.execute()).rejects.toBeInstanceOf(BackupFileInvalidError);
    expect(database.collection('products').get('product-actual')).toBeDefined();
  });

  test('las categorías del sistema ni se borran ni se reescriben (triggers de SPEC 12)', async () => {
    // Semilla local con nombre propio: si el respaldo la borrara o la
    // reescribiera, el nombre cambiaría.
    const SYSTEM_ID = 'category-system-electro';
    const localSystem: Category = {
      id: SYSTEM_ID,
      name: 'Electrodomésticos local',
      icon: 'plug',
      color: '#34C759',
      defaultWarrantyMonths: 12,
      isSystem: true,
      createdAt: '2026-01-01',
    };

    const base = validDocument();
    const document: BackupDocumentV1 = {
      ...base,
      categories: [
        // La misma semilla del sistema, con otro nombre (otro dispositivo).
        {
          id: SYSTEM_ID,
          name: 'Electrodomésticos del respaldo',
          icon: 'plug',
          color: '#34C759',
          defaultWarrantyMonths: 12,
          isSystem: true,
          createdAt: '2026-01-01',
        } satisfies Category,
        ...base.categories,
      ],
    };

    const { database, useCase } = createFixture(jest.fn().mockResolvedValue(document));
    database.collection<Category>('categories').set(SYSTEM_ID, localSystem);

    const result = await useCase.execute();

    expect(result).toEqual({ restored: true, purchasesCount: 1 });
    // La semilla local queda INTACTA: ni borrada ni sobrescrita por la
    // copia del respaldo (la base real la protege con triggers).
    expect(database.collection<Category>('categories').get(SYSTEM_ID)).toEqual(localSystem);
    // Las categorías de usuario sí se reemplazan: la actual desaparece y
    // la del documento queda.
    expect(database.collection('categories').get('category-actual')).toBeUndefined();
    expect(database.collection('categories').get('category-restore-electro')).toBeDefined();
  });
});
