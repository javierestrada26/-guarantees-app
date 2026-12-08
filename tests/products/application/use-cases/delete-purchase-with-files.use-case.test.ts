import {
  FakeAttachmentRepository,
  FakeClaimRepository,
  FakeDatabase,
  FakeFileStorage,
  FakeProductRepository,
  FakeReminderRepository,
  FakeTransactionManager,
  FakeWarrantyRepository,
  SequentialIdGenerator,
} from '../../../helpers/fake-persistence';
import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import type { Claim } from '../../../../src/claims/domain/entities/claim.entity';
import type { Reminder } from '../../../../src/reminders/domain/entities/reminder.entity';
import type { Attachment } from '../../../../src/attachments/domain/entities/attachment.entity';
import { DeleteProductUseCase } from '../../../../src/products/application/use-cases/delete-product.use-case';
import { DeletePurchaseWithFilesUseCase } from '../../../../src/products/application/use-cases/delete-purchase-with-files.use-case';

const PRODUCT_ID = 'product-hervidor';
const WARRANTY_ID = 'warranty-hervidor';
const CLAIM_ID = 'claim-hervidor';

function demoProduct(): Product {
  return {
    id: PRODUCT_ID,
    name: 'Hervidor Oster',
    categoryId: 'category-demo-electro',
    storeId: 'store-demo-falabella',
    purchaseDate: '2026-11-18',
    createdAt: '2026-11-18',
    updatedAt: '2026-11-18',
  };
}

function demoWarranty(): Warranty {
  return {
    id: WARRANTY_ID,
    productId: PRODUCT_ID,
    type: 'manufacturer',
    provider: 'Fabricante',
    startDate: '2026-11-18',
    durationMonths: 12,
    endDate: '2027-11-18',
    isArchived: false,
    createdAt: '2026-11-18',
    updatedAt: '2026-11-18',
  };
}

function demoClaim(): Claim {
  return {
    id: CLAIM_ID,
    warrantyId: WARRANTY_ID,
    issue: 'No calienta',
    status: 'open',
    openedAt: '2026-11-20',
    updatedAt: '2026-11-20',
  };
}

function demoReminder(): Reminder {
  return {
    id: 'reminder-hervidor-30',
    warrantyId: WARRANTY_ID,
    offsetDays: 30,
    fireAt: '2027-10-19',
    status: 'scheduled',
    createdAt: '2026-11-18',
  };
}

function demoAttachment(
  id: string,
  ownerType: Attachment['ownerType'],
  ownerId: string,
  fileUri: string,
): Attachment {
  return {
    id,
    ownerType,
    ownerId,
    kind: 'receipt',
    fileName: `${id}.jpg`,
    fileUri,
    mimeType: 'image/jpeg',
    sizeBytes: 1024,
    createdAt: '2026-11-18',
  };
}

/**
 * Fixture (SPEC 13): compra con un archivo guardado en cada nivel del
 * agregado (producto, garantía y reclamación) más un adjunto con URI de
 * otra plataforma (`demo://`), como los que siembra el escenario demo.
 */
async function createFixture() {
  const database = new FakeDatabase();
  database.collection<Product>('products').set(PRODUCT_ID, demoProduct());
  database.collection<Warranty>('warranties').set(WARRANTY_ID, demoWarranty());
  database.collection<Claim>('claims').set(CLAIM_ID, demoClaim());
  database.collection<Reminder>('reminders').set('reminder-hervidor-30', demoReminder());

  const fileStorage = new FakeFileStorage(new SequentialIdGenerator('file'));
  const receiptUri = await fileStorage.save({
    sourceUri: 'file:///cache/recibo.jpg',
    fileName: 'recibo.jpg',
    mimeType: 'image/jpeg',
  });
  const warrantyDocUri = await fileStorage.save({
    sourceUri: 'file:///cache/garantia.pdf',
    fileName: 'garantia.pdf',
    mimeType: 'application/pdf',
  });
  const claimPhotoUri = await fileStorage.save({
    sourceUri: 'file:///cache/reclamo.jpg',
    fileName: 'reclamo.jpg',
    mimeType: 'image/jpeg',
  });

  const attachmentRepository = new FakeAttachmentRepository(database);
  database.collection<Attachment>('attachments').set(
    'attachment-product',
    demoAttachment('attachment-product', 'product', PRODUCT_ID, receiptUri.fileUri),
  );
  database.collection<Attachment>('attachments').set(
    'attachment-warranty',
    demoAttachment('attachment-warranty', 'warranty', WARRANTY_ID, warrantyDocUri.fileUri),
  );
  database.collection<Attachment>('attachments').set(
    'attachment-claim',
    demoAttachment('attachment-claim', 'claim', CLAIM_ID, claimPhotoUri.fileUri),
  );
  database.collection<Attachment>('attachments').set(
    'attachment-demo',
    demoAttachment('attachment-demo', 'product', PRODUCT_ID, 'demo://receipts/recibo-demo.jpg'),
  );

  const productRepository = new FakeProductRepository(database);
  const warrantyRepository = new FakeWarrantyRepository(database);
  const reminderRepository = new FakeReminderRepository(database);
  const claimRepository = new FakeClaimRepository(database);

  const deleteProduct = new DeleteProductUseCase({
    productRepository,
    warrantyRepository,
    reminderRepository,
    claimRepository,
    attachmentRepository,
    transactionManager: new FakeTransactionManager(database),
  });

  const useCase = new DeletePurchaseWithFilesUseCase({
    productRepository,
    warrantyRepository,
    claimRepository,
    attachmentRepository,
    fileStorage,
    deleteProduct,
  });

  return {
    database,
    fileStorage,
    receiptUri: receiptUri.fileUri,
    warrantyDocUri: warrantyDocUri.fileUri,
    claimPhotoUri: claimPhotoUri.fileUri,
    useCase,
  };
}

describe('DeletePurchaseWithFilesUseCase (SPEC 13)', () => {
  test('borra el agregado y los archivos de todos los niveles después del commit', async () => {
    const fixture = await createFixture();
    const order: string[] = [];
    const originalRemove = fixture.fileStorage.remove.bind(fixture.fileStorage);
    fixture.fileStorage.remove = async (fileUri: string) => {
      order.push(`file.remove:${fileUri}`);
      await originalRemove(fileUri);
    };

    const result = await fixture.useCase.execute(PRODUCT_ID);

    expect(result).toEqual({ deleted: true, failedFiles: 0 });
    // El agregado completo desaparece de la base.
    expect(await new FakeProductRepository(fixture.database).findById(PRODUCT_ID)).toBeNull();
    expect(await new FakeWarrantyRepository(fixture.database).findAll()).toEqual([]);
    expect(await new FakeClaimRepository(fixture.database).findAll()).toEqual([]);
    expect(await new FakeReminderRepository(fixture.database).findAll()).toEqual([]);
    expect(await new FakeAttachmentRepository(fixture.database).findAll()).toEqual([]);
    // Los archivos físicos dejan de existir.
    expect(await fixture.fileStorage.exists(fixture.receiptUri)).toBe(false);
    expect(await fixture.fileStorage.exists(fixture.warrantyDocUri)).toBe(false);
    expect(await fixture.fileStorage.exists(fixture.claimPhotoUri)).toBe(false);
    // Los cuatro adjuntos del agregado se intentaron borrar en el orden
    // de recolección: producto (recibo + URI demo de otra plataforma,
    // no-op silencioso), garantía y reclamación.
    expect(order).toEqual([
      `file.remove:${fixture.receiptUri}`,
      'file.remove:demo://receipts/recibo-demo.jpg',
      `file.remove:${fixture.warrantyDocUri}`,
      `file.remove:${fixture.claimPhotoUri}`,
    ]);
  });

  test('un fallo de archivo no revierte el borrado en base y queda contado', async () => {
    const fixture = await createFixture();
    fixture.fileStorage.failRemoving = true;

    const result = await fixture.useCase.execute(PRODUCT_ID);

    // La base se borró igualmente...
    expect(result.deleted).toBe(true);
    expect(await new FakeProductRepository(fixture.database).findById(PRODUCT_ID)).toBeNull();
    expect(await new FakeAttachmentRepository(fixture.database).findAll()).toEqual([]);
    // ...y el conteo informa los archivos que no pudieron borrarse
    // (los tres guardados; el URI demo:// es no-op, no cuenta como fallo).
    expect(result.failedFiles).toBe(3);
  });

  test('una compra inexistente devuelve deleted false sin tocar archivos', async () => {
    const fixture = await createFixture();
    const before = (await new FakeAttachmentRepository(fixture.database).findAll()).length;

    const result = await fixture.useCase.execute('product-inexistente');

    expect(result).toEqual({ deleted: false, failedFiles: 0 });
    expect(await new FakeProductRepository(fixture.database).findById(PRODUCT_ID)).not.toBeNull();
    expect(await new FakeAttachmentRepository(fixture.database).findAll()).toHaveLength(before);
    expect(await fixture.fileStorage.exists(fixture.receiptUri)).toBe(true);
  });

  test('propaga sin envolver el error de la fase transaccional sin borrar archivos', async () => {
    const fixture = await createFixture();
    const failure = new Error('fallo transaccional del borrado');
    const useCase = new DeletePurchaseWithFilesUseCase({
      productRepository: new FakeProductRepository(fixture.database),
      warrantyRepository: new FakeWarrantyRepository(fixture.database),
      claimRepository: new FakeClaimRepository(fixture.database),
      attachmentRepository: new FakeAttachmentRepository(fixture.database),
      fileStorage: fixture.fileStorage,
      deleteProduct: {
        execute: jest.fn().mockRejectedValue(failure),
      },
    });

    await expect(useCase.execute(PRODUCT_ID)).rejects.toBe(failure);
    // Nada se borró: el fallo abortó antes de la fase de archivos.
    expect(await new FakeProductRepository(fixture.database).findById(PRODUCT_ID)).not.toBeNull();
    expect(await fixture.fileStorage.exists(fixture.receiptUri)).toBe(true);
  });
});
