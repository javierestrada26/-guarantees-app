import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import type { Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../../../src/warranties/domain/repositories/warranty.repository';
import type { Reminder } from '../../../../src/reminders/domain/entities/reminder.entity';
import type { ReminderRepository } from '../../../../src/reminders/domain/repositories/reminder.repository';
import type { Claim } from '../../../../src/claims/domain/entities/claim.entity';
import type { ClaimRepository } from '../../../../src/claims/domain/repositories/claim.repository';
import type {
  Attachment,
  AttachmentOwner,
} from '../../../../src/attachments/domain/entities/attachment.entity';
import type { AttachmentRepository } from '../../../../src/attachments/domain/repositories/attachment.repository';
import type { TransactionManager } from '../../../../src/shared/application/ports/transaction-manager';
import { DeleteProductUseCase } from '../../../../src/products/application/use-cases/delete-product.use-case';

/** Producto raíz del agregado. */
function aggregateProduct(): Product {
  return {
    id: 'product-taladro',
    name: 'Taladro percutor',
    categoryId: 'category-user-herramientas',
    purchaseDate: '2026-11-15',
    createdAt: '2026-11-15',
    updatedAt: '2026-11-15',
  };
}

/** Adjunto del producto. */
function productAttachment(): Attachment {
  return {
    id: 'attachment-product-receipt',
    ownerType: 'product',
    ownerId: 'product-taladro',
    kind: 'receipt',
    fileUri: 'file://docs/receipt-taladro.pdf',
    fileName: 'receipt-taladro.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 120_000,
    createdAt: '2026-11-15',
  };
}

/** Primera garantía: con adjuntos, recordatorio y una reclamación. */
function firstWarranty(): Warranty {
  return {
    id: 'warranty-fabricante-taladro',
    productId: 'product-taladro',
    type: 'manufacturer',
    provider: 'Bosch',
    startDate: '2026-11-20',
    durationMonths: 12,
    endDate: '2027-11-20',
    isArchived: false,
    createdAt: '2026-11-20',
    updatedAt: '2026-11-20',
  };
}

/** Segunda garantía: sin ninguna dependencia. */
function secondWarranty(): Warranty {
  return {
    id: 'warranty-tienda-taladro',
    productId: 'product-taladro',
    type: 'store',
    provider: 'Ferretería Central',
    startDate: '2026-11-15',
    durationMonths: 24,
    endDate: '2028-11-15',
    isArchived: false,
    createdAt: '2026-11-15',
    updatedAt: '2026-11-15',
  };
}

/** Adjunto de la primera garantía. */
function warrantyCardAttachment(suffix: string): Attachment {
  return {
    id: `attachment-warranty-card-${suffix}`,
    ownerType: 'warranty',
    ownerId: 'warranty-fabricante-taladro',
    kind: 'warranty_card',
    fileUri: `file://docs/warranty-card-${suffix}.pdf`,
    fileName: `warranty-card-${suffix}.pdf`,
    mimeType: 'application/pdf',
    sizeBytes: 90_000,
    createdAt: '2026-11-20',
  };
}

/** Recordatorio de la primera garantía. */
function renewalReminder(): Reminder {
  return {
    id: 'reminder-renewal',
    warrantyId: 'warranty-fabricante-taladro',
    offsetDays: 30,
    fireAt: '2027-10-21',
    status: 'scheduled',
    createdAt: '2026-11-20',
  };
}

/** Reclamación de la primera garantía. */
function brokenClaim(): Claim {
  return {
    id: 'claim-broken-chuck',
    warrantyId: 'warranty-fabricante-taladro',
    issue: 'Mandril flojo',
    status: 'open',
    openedAt: '2026-11-25',
    updatedAt: '2026-11-25',
  };
}

/** Adjunto de la reclamación. */
function claimPhotoAttachment(): Attachment {
  return {
    id: 'attachment-claim-photo',
    ownerType: 'claim',
    ownerId: 'claim-broken-chuck',
    kind: 'photo',
    fileUri: 'file://photos/chuck.jpg',
    fileName: 'chuck.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 480_000,
    createdAt: '2026-11-25',
  };
}

/** Datos que sirven los dobles de los puertos. */
interface ScenarioData {
  readonly product: Product | null;
  readonly productAttachments: readonly Attachment[];
  readonly warranties: readonly Warranty[];
  readonly attachmentsByWarranty: Readonly<
    Record<string, readonly Attachment[]>
  >;
  readonly remindersByWarranty: Readonly<Record<string, readonly Reminder[]>>;
  readonly claimsByWarranty: Readonly<Record<string, readonly Claim[]>>;
  readonly attachmentsByClaim: Readonly<Record<string, readonly Attachment[]>>;
  /** Etiqueta de la operación que debe fallar (propaga el error). */
  readonly failAt?: string;
  /** `false`: el doble de `TransactionManager` no ejecuta el callback. */
  readonly invokeOperation?: boolean;
}

/** Agregado completo: producto con adjunto, dos garantías y dependencias. */
function fullCascadeData(): ScenarioData {
  return {
    product: aggregateProduct(),
    productAttachments: [productAttachment()],
    warranties: [firstWarranty(), secondWarranty()],
    attachmentsByWarranty: {
      'warranty-fabricante-taladro': [
        warrantyCardAttachment('1'),
        warrantyCardAttachment('2'),
      ],
      'warranty-tienda-taladro': [],
    },
    remindersByWarranty: {
      'warranty-fabricante-taladro': [renewalReminder()],
      'warranty-tienda-taladro': [],
    },
    claimsByWarranty: {
      'warranty-fabricante-taladro': [brokenClaim()],
      'warranty-tienda-taladro': [],
    },
    attachmentsByClaim: {
      'claim-broken-chuck': [claimPhotoAttachment()],
    },
  };
}

/** Agregado sin ninguna dependencia. */
function noDependenciesData(): ScenarioData {
  return {
    product: aggregateProduct(),
    productAttachments: [],
    warranties: [],
    attachmentsByWarranty: {},
    remindersByWarranty: {},
    claimsByWarranty: {},
    attachmentsByClaim: {},
  };
}

/** Producto ausente. */
function absentProductData(): ScenarioData {
  return {
    product: null,
    productAttachments: [],
    warranties: [],
    attachmentsByWarranty: {},
    remindersByWarranty: {},
    claimsByWarranty: {},
    attachmentsByClaim: {},
  };
}

/**
 * Dobles de los seis puertos del caso de uso. Cada operación registra su
 * etiqueta en `order` cuando se ejecuta, lo que permite verificar la
 * secuencia exacta de la cascada; `failAt` hace fallar una operación
 * concreta para probar la propagación.
 */
function createScenario(data: ScenarioData): {
  order: string[];
  runInTransaction: jest.Mock;
  useCase: DeleteProductUseCase;
} {
  const order: string[] = [];

  const maybeFail = (entry: string): void => {
    if (data.failAt !== undefined && data.failAt === entry) {
      throw new Error(`fallo simulado en ${entry}`);
    }
  };

  const runInTransaction = jest.fn(
    async (operation: () => Promise<void>): Promise<void> => {
      order.push('transaction.runInTransaction');
      if (data.invokeOperation === false) {
        return;
      }
      await operation();
    },
  );
  // `jest.fn` infiere una firma concreta (no genérica); el puerto exige
  // la firma genérica `runInTransaction<T>`, de ahí la conversión de doble.
  const transactionManager: TransactionManager = {
    runInTransaction:
      runInTransaction as unknown as TransactionManager['runInTransaction'],
  };

  const productRepository: ProductRepository = {
    findById: jest.fn(async (id: string): Promise<Product | null> => {
      const entry = `product.findById:${id}`;
      order.push(entry);
      maybeFail(entry);
      return data.product;
    }),
    findAll: jest.fn(),
    findByCategoryId: jest.fn(),
    findByStoreId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(async (id: string): Promise<void> => {
      const entry = `product.delete:${id}`;
      order.push(entry);
      maybeFail(entry);
    }),
  };

  const warrantyRepository: WarrantyRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByProductId: jest.fn(
      async (productId: string): Promise<readonly Warranty[]> => {
        const entry = `warranty.findByProductId:${productId}`;
        order.push(entry);
        maybeFail(entry);
        return data.warranties;
      },
    ),
    save: jest.fn(),
    delete: jest.fn(async (id: string): Promise<void> => {
      const entry = `warranty.delete:${id}`;
      order.push(entry);
      maybeFail(entry);
    }),
  };

  const reminderRepository: ReminderRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByWarrantyId: jest.fn(
      async (warrantyId: string): Promise<readonly Reminder[]> => {
        const entry = `reminder.findByWarrantyId:${warrantyId}`;
        order.push(entry);
        maybeFail(entry);
        return data.remindersByWarranty[warrantyId] ?? [];
      },
    ),
    save: jest.fn(),
    delete: jest.fn(async (id: string): Promise<void> => {
      const entry = `reminder.delete:${id}`;
      order.push(entry);
      maybeFail(entry);
    }),
  };

  const claimRepository: ClaimRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByWarrantyId: jest.fn(
      async (warrantyId: string): Promise<readonly Claim[]> => {
        const entry = `claim.findByWarrantyId:${warrantyId}`;
        order.push(entry);
        maybeFail(entry);
        return data.claimsByWarranty[warrantyId] ?? [];
      },
    ),
    save: jest.fn(),
    delete: jest.fn(async (id: string): Promise<void> => {
      const entry = `claim.delete:${id}`;
      order.push(entry);
      maybeFail(entry);
    }),
  };

  const attachmentRepository: AttachmentRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByOwner: jest.fn(
      async (
        ownerType: AttachmentOwner,
        ownerId: string,
      ): Promise<readonly Attachment[]> => {
        const entry = `attachment.findByOwner:${ownerType}:${ownerId}`;
        order.push(entry);
        maybeFail(entry);
        if (ownerType === 'product') {
          return data.productAttachments;
        }
        if (ownerType === 'warranty') {
          return data.attachmentsByWarranty[ownerId] ?? [];
        }
        return data.attachmentsByClaim[ownerId] ?? [];
      },
    ),
    save: jest.fn(),
    delete: jest.fn(async (id: string): Promise<void> => {
      const entry = `attachment.delete:${id}`;
      order.push(entry);
      maybeFail(entry);
    }),
  };

  const useCase = new DeleteProductUseCase({
    productRepository,
    warrantyRepository,
    reminderRepository,
    claimRepository,
    attachmentRepository,
    transactionManager,
  });

  return { order, runInTransaction, useCase };
}

/** Orden esperado de la cascada completa del agregado de `fullCascadeData`. */
function expectedCascadeOrder(): string[] {
  return [
    'transaction.runInTransaction',
    'product.findById:product-taladro',
    'attachment.findByOwner:product:product-taladro',
    'attachment.delete:attachment-product-receipt',
    'warranty.findByProductId:product-taladro',
    // Primera garantía: adjuntos, recordatorios, reclamaciones y al final la garantía.
    'attachment.findByOwner:warranty:warranty-fabricante-taladro',
    'attachment.delete:attachment-warranty-card-1',
    'attachment.delete:attachment-warranty-card-2',
    'reminder.findByWarrantyId:warranty-fabricante-taladro',
    'reminder.delete:reminder-renewal',
    'claim.findByWarrantyId:warranty-fabricante-taladro',
    'attachment.findByOwner:claim:claim-broken-chuck',
    'attachment.delete:attachment-claim-photo',
    'claim.delete:claim-broken-chuck',
    'warranty.delete:warranty-fabricante-taladro',
    // Segunda garantía: sin dependencias, pero con sus consultas.
    'attachment.findByOwner:warranty:warranty-tienda-taladro',
    'reminder.findByWarrantyId:warranty-tienda-taladro',
    'claim.findByWarrantyId:warranty-tienda-taladro',
    'warranty.delete:warranty-tienda-taladro',
    // El producto se elimina al final.
    'product.delete:product-taladro',
  ];
}

describe('DeleteProductUseCase', () => {
  test('ejecuta la cascada completa en una única transacción y en el orden correcto', async () => {
    const scenario = createScenario(fullCascadeData());

    await expect(scenario.useCase.execute('product-taladro')).resolves
      .toBeUndefined();

    expect(scenario.runInTransaction).toHaveBeenCalledTimes(1);
    expect(scenario.order).toEqual(expectedCascadeOrder());
  });

  test('no ejecuta ninguna lectura ni escritura fuera del callback transaccional', async () => {
    const scenario = createScenario({
      ...fullCascadeData(),
      invokeOperation: false,
    });

    await expect(scenario.useCase.execute('product-taladro')).resolves
      .toBeUndefined();

    // El único registro es el intento de transacción: el resto del trabajo
    // vive dentro del callback que el doble nunca ejecutó.
    expect(scenario.runInTransaction).toHaveBeenCalledTimes(1);
    expect(scenario.order).toEqual(['transaction.runInTransaction']);
  });

  test('elimina el producto sin dependencias tras consultar sus relaciones vacías', async () => {
    const scenario = createScenario(noDependenciesData());

    await expect(scenario.useCase.execute('product-taladro')).resolves
      .toBeUndefined();

    expect(scenario.order).toEqual([
      'transaction.runInTransaction',
      'product.findById:product-taladro',
      'attachment.findByOwner:product:product-taladro',
      'warranty.findByProductId:product-taladro',
      'product.delete:product-taladro',
    ]);
  });

  test('termina sin más consultas ni borrados cuando el producto no existe', async () => {
    const scenario = createScenario(absentProductData());

    await expect(scenario.useCase.execute('product-inexistente')).resolves
      .toBeUndefined();

    expect(scenario.runInTransaction).toHaveBeenCalledTimes(1);
    expect(scenario.order).toEqual([
      'transaction.runInTransaction',
      'product.findById:product-inexistente',
    ]);
  });

  test('propaga el error de mitad de cascada sin borrados posteriores al punto de fallo', async () => {
    const failEntry = 'warranty.delete:warranty-fabricante-taladro';
    const scenario = createScenario({
      ...fullCascadeData(),
      failAt: failEntry,
    });

    await expect(scenario.useCase.execute('product-taladro')).rejects.toThrow(
      `fallo simulado en ${failEntry}`,
    );

    const expected = expectedCascadeOrder();
    expect(scenario.order).toEqual(
      expected.slice(0, expected.indexOf(failEntry) + 1),
    );
  });

  test('propaga sin envolver el error del TransactionManager sin ejecutar la cascada', async () => {
    const scenario = createScenario(fullCascadeData());
    const failure = new Error('fallo al abrir la transacción');
    scenario.runInTransaction.mockRejectedValueOnce(failure);

    await expect(scenario.useCase.execute('product-taladro')).rejects.toBe(
      failure,
    );
    expect(scenario.order).toEqual([]);
  });
});
