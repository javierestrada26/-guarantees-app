import {
  createAttachment,
  type Attachment,
} from '../../../../src/attachments/domain/entities/attachment.entity';
import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import type { Claim } from '../../../../src/claims/domain/entities/claim.entity';
import type { AttachmentRepository } from '../../../../src/attachments/domain/repositories/attachment.repository';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import type { WarrantyRepository } from '../../../../src/warranties/domain/repositories/warranty.repository';
import type { ClaimRepository } from '../../../../src/claims/domain/repositories/claim.repository';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import {
  UpdateAttachmentUseCase,
  type UpdateAttachmentInput,
} from '../../../../src/attachments/application/use-cases/update-attachment.use-case';

const ATTACHMENT_ID = 'attachment-factura-taladro';

/** Adjunto existente, como lo rehidrataría el repositorio. */
function existingAttachment(): Attachment {
  return {
    id: ATTACHMENT_ID,
    ownerType: 'product',
    ownerId: 'product-taladro',
    kind: 'receipt',
    fileUri: 'file:///tmp/factura-taladro.jpg',
    fileName: 'factura-taladro.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 2048,
    createdAt: '2026-12-01',
  };
}

/** Producto existente: dueño actual del adjunto. */
function existingProduct(): Product {
  return {
    id: 'product-taladro',
    name: 'Taladro percutor',
    brand: 'Bosch',
    categoryId: 'category-user-herramientas',
    storeId: 'store-ferreteria-central',
    purchaseDate: '2026-11-15',
    createdAt: '2026-11-15',
    updatedAt: '2026-11-15',
  };
}

/** Garantía existente: dueño válido de reasignación. */
function existingWarranty(): Warranty {
  return {
    id: 'warranty-refri',
    productId: 'product-refri',
    type: 'store',
    provider: 'Liverpool',
    startDate: '2026-10-15',
    durationMonths: 12,
    endDate: '2027-10-15',
    isArchived: false,
    createdAt: '2026-10-15',
    updatedAt: '2026-10-15',
  };
}

/** Reclamación existente: dueño válido de reasignación. */
function existingClaim(): Claim {
  return {
    id: 'claim-puerta-rota',
    warrantyId: 'warranty-refri',
    issue: 'Bisagra de puerta rota',
    status: 'open',
    openedAt: '2026-12-03',
    updatedAt: '2026-12-03',
  };
}

/** Dobles de los cuatro puertos del caso de uso. */
function createDoubles(): {
  findById: jest.Mock;
  save: jest.Mock;
  findProductById: jest.Mock;
  findWarrantyById: jest.Mock;
  findClaimById: jest.Mock;
  useCase: UpdateAttachmentUseCase;
} {
  const findById = jest.fn().mockResolvedValue(existingAttachment());
  const save = jest.fn().mockResolvedValue(undefined);
  const attachmentRepository: AttachmentRepository = {
    findById,
    findAll: jest.fn(),
    findByOwner: jest.fn(),
    save,
    delete: jest.fn(),
  };
  const findProductById = jest.fn().mockResolvedValue(existingProduct());
  const productRepository: ProductRepository = {
    findById: findProductById,
    findAll: jest.fn(),
    findByCategoryId: jest.fn(),
    findByStoreId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const findWarrantyById = jest.fn().mockResolvedValue(existingWarranty());
  const warrantyRepository: WarrantyRepository = {
    findById: findWarrantyById,
    findAll: jest.fn(),
    findByProductId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const findClaimById = jest.fn().mockResolvedValue(existingClaim());
  const claimRepository: ClaimRepository = {
    findById: findClaimById,
    findAll: jest.fn(),
    findByWarrantyId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const useCase = new UpdateAttachmentUseCase({
    attachmentRepository,
    productRepository,
    warrantyRepository,
    claimRepository,
  });
  return {
    findById,
    save,
    findProductById,
    findWarrantyById,
    findClaimById,
    useCase,
  };
}

describe('UpdateAttachmentUseCase', () => {
  test('actualiza metadatos conservando id y createdAt y valida el dueño aunque no cambie', async () => {
    const { save, findProductById, findWarrantyById, findClaimById, useCase } =
      createDoubles();
    const input: UpdateAttachmentInput = {
      id: ATTACHMENT_ID,
      changes: {
        kind: 'invoice',
        fileName: 'factura-taladro-v2.jpg',
        sizeBytes: 4096,
      },
    };

    const updated = await useCase.execute(input);

    const expected = createAttachment({
      ...existingAttachment(),
      kind: 'invoice',
      fileName: 'factura-taladro-v2.jpg',
      sizeBytes: 4096,
    });
    expect(findProductById).toHaveBeenCalledTimes(1);
    expect(findWarrantyById).not.toHaveBeenCalled();
    expect(findClaimById).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
    expect(updated).toEqual(expected);
    expect(updated.id).toBe(ATTACHMENT_ID);
    expect(updated.createdAt).toBe('2026-12-01');
  });

  test('los campos omitidos o con valor undefined conservan su valor actual', async () => {
    const { save, useCase } = createDoubles();
    const input: UpdateAttachmentInput = {
      id: ATTACHMENT_ID,
      changes: {
        kind: 'manual',
        // Explícitamente undefined: conserva el nombre de archivo actual.
        fileName: undefined,
      },
    };

    const updated = await useCase.execute(input);

    const expected = createAttachment({
      ...existingAttachment(),
      kind: 'manual',
    });
    expect(updated).toEqual(expected);
    expect(save).toHaveBeenCalledWith(expected);
  });

  test('reasigna el dueño del adjunto validando solo el dueño resultante', async () => {
    const { save, findProductById, findWarrantyById, findClaimById, useCase } =
      createDoubles();
    const input: UpdateAttachmentInput = {
      id: ATTACHMENT_ID,
      changes: {
        ownerType: 'claim',
        ownerId: 'claim-puerta-rota',
      },
    };

    const updated = await useCase.execute(input);

    const expected = createAttachment({
      ...existingAttachment(),
      ownerType: 'claim',
      ownerId: 'claim-puerta-rota',
    });
    expect(findClaimById).toHaveBeenCalledTimes(1);
    expect(findClaimById).toHaveBeenCalledWith('claim-puerta-rota');
    expect(findProductById).not.toHaveBeenCalled();
    expect(findWarrantyById).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledWith(expected);
    expect(updated).toEqual(expected);
    expect(updated.id).toBe(ATTACHMENT_ID);
    expect(updated.createdAt).toBe('2026-12-01');
  });

  test('lanza NotFoundError y no consulta dueños ni guarda cuando el adjunto no existe', async () => {
    const { findById, save, findProductById, findWarrantyById, findClaimById, useCase } =
      createDoubles();
    findById.mockResolvedValue(null);

    let thrown: unknown;
    try {
      await useCase.execute({ id: 'attachment-inexistente', changes: {} });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Attachment');
    expect((thrown as NotFoundError).id).toBe('attachment-inexistente');
    expect(findProductById).not.toHaveBeenCalled();
    expect(findWarrantyById).not.toHaveBeenCalled();
    expect(findClaimById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  test.each([
    {
      description: 'producto, sin cambiar el dueño',
      changes: {} as UpdateAttachmentInput['changes'],
      findKey: 'findProductById' as const,
      entity: 'Product',
      ownerId: 'product-taladro',
    },
    {
      description: 'garantía, reasignando el dueño',
      changes: {
        ownerType: 'warranty',
        ownerId: 'warranty-refri',
      } as UpdateAttachmentInput['changes'],
      findKey: 'findWarrantyById' as const,
      entity: 'Warranty',
      ownerId: 'warranty-refri',
    },
    {
      description: 'reclamación, reasignando el dueño',
      changes: {
        ownerType: 'claim',
        ownerId: 'claim-puerta-rota',
      } as UpdateAttachmentInput['changes'],
      findKey: 'findClaimById' as const,
      entity: 'Claim',
      ownerId: 'claim-puerta-rota',
    },
  ])(
    'lanza NotFoundError ($entity) y no guarda cuando el dueño ($description) no existe',
    async ({ changes, findKey, entity, ownerId }) => {
      const doubles = createDoubles();
      doubles[findKey].mockResolvedValue(null);

      let thrown: unknown;
      try {
        await doubles.useCase.execute({ id: ATTACHMENT_ID, changes });
      } catch (error) {
        thrown = error;
      }

      expect(thrown).toBeInstanceOf(NotFoundError);
      expect((thrown as NotFoundError).entity).toBe(entity);
      expect((thrown as NotFoundError).id).toBe(ownerId);
      expect(doubles.save).not.toHaveBeenCalled();
    },
  );

  test('propaga el DomainValidationError de la revalidación antes de consultar el dueño y sin guardar', async () => {
    const { save, findProductById, findWarrantyById, findClaimById, useCase } =
      createDoubles();
    const input: UpdateAttachmentInput = {
      id: ATTACHMENT_ID,
      changes: {
        // MIME no permitido: solo se admite image/* o application/pdf.
        mimeType: 'text/plain',
      },
    };

    let thrown: unknown;
    try {
      await useCase.execute(input);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('mimeType');
    expect(findProductById).not.toHaveBeenCalled();
    expect(findWarrantyById).not.toHaveBeenCalled();
    expect(findClaimById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga sin envolver el error del repositorio al guardar', async () => {
    const { save, useCase } = createDoubles();
    const failure = new Error('fallo de escritura del almacenamiento');
    save.mockRejectedValue(failure);

    await expect(
      useCase.execute({ id: ATTACHMENT_ID, changes: {} }),
    ).rejects.toBe(failure);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
