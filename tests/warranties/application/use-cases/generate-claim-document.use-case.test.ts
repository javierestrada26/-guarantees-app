import {
  FakeAttachmentRepository,
  FakeDatabase,
  FakeProductRepository,
  FakeSettingsRepository,
  FakeStoreRepository,
  FakeWarrantyRepository,
  fixedClock,
} from '../../../helpers/fake-persistence';
import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import type { Attachment } from '../../../../src/attachments/domain/entities/attachment.entity';
import { GenerateClaimDocumentUseCase } from '../../../../src/warranties/application/use-cases/generate-claim-document.use-case';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';

const TODAY = '2026-12-07';

function demoProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'product-hervidor',
    name: 'Hervidor <Oster> 1.7L',
    categoryId: 'category-demo-electro',
    storeId: 'store-demo-falabella',
    purchaseDate: '2026-11-18',
    purchasePrice: { amountCents: 3_499_000, currency: 'CLP' },
    createdAt: '2026-11-18',
    updatedAt: '2026-11-18',
    ...overrides,
  };
}

function baseWarranty(): Warranty {
  return {
    id: 'warranty-base',
    productId: 'product-hervidor',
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

function extendedWarranty(): Warranty {
  return {
    ...baseWarranty(),
    id: 'warranty-ext',
    type: 'extended',
    provider: 'Tienda',
    startDate: '2027-11-18',
    durationMonths: 6,
    endDate: '2028-05-18',
    createdAt: '2027-11-01',
    updatedAt: '2027-11-01',
  };
}

function receiptAttachment(): Attachment {
  return {
    id: 'attachment-recibo',
    ownerType: 'product',
    ownerId: 'product-hervidor',
    kind: 'receipt',
    fileName: 'recibo-20261118-101530.jpg',
    fileUri: 'fake-file://recibo-1',
    mimeType: 'image/jpeg',
    sizeBytes: 17_075,
    createdAt: '2026-11-18',
  };
}

function createFixture(overrides: {
  readonly product?: Product | null;
  readonly warranties?: readonly Warranty[];
  readonly attachments?: readonly Attachment[];
} = {}) {
  const database = new FakeDatabase();
  const product = overrides.product ?? demoProduct();
  if (product !== null) {
    database.collection<Product>('products').set(product.id, product);
    database
      .collection<Warranty>('warranties')
      .set('warranty-base', overrides.warranties?.[0] ?? baseWarranty());
    if ((overrides.warranties?.length ?? 0) > 1) {
      database.collection<Warranty>('warranties').set('warranty-ext', overrides.warranties![1]!);
    }
    for (const attachment of overrides.attachments ?? [receiptAttachment()]) {
      database.collection<Attachment>('attachments').set(attachment.id, attachment);
    }
    database
      .collection('stores')
      .set('store-demo-falabella', { id: 'store-demo-falabella', name: 'Falabella', createdAt: '2026-11-01' });
  }

  const useCase = new GenerateClaimDocumentUseCase({
    productRepository: new FakeProductRepository(database),
    storeRepository: new FakeStoreRepository(database),
    warrantyRepository: new FakeWarrantyRepository(database),
    attachmentRepository: new FakeAttachmentRepository(database),
    settingsRepository: new FakeSettingsRepository(database),
    clock: fixedClock(TODAY),
  });

  return { database, useCase };
}

describe('GenerateClaimDocumentUseCase (SPEC 13)', () => {
  test('genera el documento con producto, tienda, fechas, precio, estado y cobertura', async () => {
    const { useCase } = createFixture({
      warranties: [baseWarranty(), extendedWarranty()],
    });

    const document = await useCase.execute('product-hervidor');

    expect(document.fileName).toBe('garantia-product-hervidor.pdf');
    expect(document.generatedAt).toBe(TODAY);
    // Jerarquía visual de la hoja del prototipo.
    expect(document.html).toContain('Solicitud de garantía');
    expect(document.html).toContain('7 dic 2026');
    expect(document.html).toContain('Hervidor &lt;Oster&gt; 1.7L');
    expect(document.html).toContain('Falabella');
    expect(document.html).toContain('18 nov 2026');
    expect(document.html).toContain('$34.990');
    // La última garantía manda: 2028-05-18 y sigue Vigente al 7 dic 2026.
    expect(document.html).toContain('18 may 2028 (Vigente)');
    // Cobertura total: todas las garantías sumadas.
    expect(document.html).toContain('12m + 6m');
    // Del recibo solo el nombre: sin imágenes físicas.
    expect(document.html).toContain('Anexo: recibo-20261118-101530.jpg');
    expect(document.html).not.toContain('fake-file://');
    expect(document.html).not.toContain('data:image');
  });

  test('una compra sin recibo muestra «Sin recibo adjunto»', async () => {
    const { useCase } = createFixture({ attachments: [] });

    const document = await useCase.execute('product-hervidor');

    expect(document.html).toContain('Sin recibo adjunto');
  });

  test('una compra sin tienda muestra «Sin tienda» y sigue generando', async () => {
    const { useCase } = createFixture({
      product: demoProduct({ storeId: undefined }),
    });

    const document = await useCase.execute('product-hervidor');

    expect(document.html).toContain('Sin tienda');
  });

  test('lanza NotFoundError si el producto no existe', async () => {
    const { useCase } = createFixture();

    await expect(useCase.execute('product-inexistente')).rejects.toBeInstanceOf(NotFoundError);
  });
});
