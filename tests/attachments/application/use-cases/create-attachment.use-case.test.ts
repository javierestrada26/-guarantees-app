import {
  createAttachment,
  type AttachmentOwner,
} from '../../../../src/attachments/domain/entities/attachment.entity';
import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import type { Claim } from '../../../../src/claims/domain/entities/claim.entity';
import type { AttachmentRepository } from '../../../../src/attachments/domain/repositories/attachment.repository';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import type { WarrantyRepository } from '../../../../src/warranties/domain/repositories/warranty.repository';
import type { ClaimRepository } from '../../../../src/claims/domain/repositories/claim.repository';
import type { Clock } from '../../../../src/shared/domain/services/clock';
import type { IdGenerator } from '../../../../src/shared/domain/services/id-generator';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import {
  CreateAttachmentUseCase,
  type CreateAttachmentInput,
} from '../../../../src/attachments/application/use-cases/create-attachment.use-case';

/** Fecha que devuelve el doble de `Clock`. */
const TODAY = '2026-12-06';

/** Identificador que devuelve el doble de `IdGenerator`. */
const GENERATED_ID = 'attachment-factura-taladro-nuevo';

/** Producto existente: dueño válido de tipo 'product'. */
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

/** Garantía existente: dueño válido de tipo 'warranty'. */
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

/** Reclamación existente: dueño válido de tipo 'claim'. */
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

/** Entrada válida: recibo JPEG sobre un producto. */
function validProductInput(): CreateAttachmentInput {
  return {
    ownerType: 'product',
    ownerId: 'product-taladro',
    kind: 'receipt',
    fileUri: 'file:///tmp/factura-taladro.jpg',
    fileName: 'factura-taladro.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 2048,
  };
}

/**
 * Entrada válida para el dueño indicado: conserva los metadatos del
 * recibo y reasigna la asociación polimórfica.
 */
function inputForOwner(
  ownerType: AttachmentOwner,
  ownerId: string,
): CreateAttachmentInput {
  return { ...validProductInput(), ownerType, ownerId };
}

/** Dobles de los seis puertos del caso de uso. */
function createDoubles(): {
  save: jest.Mock;
  findProductById: jest.Mock;
  findWarrantyById: jest.Mock;
  findClaimById: jest.Mock;
  today: jest.Mock;
  generate: jest.Mock;
  useCase: CreateAttachmentUseCase;
} {
  const save = jest.fn().mockResolvedValue(undefined);
  const attachmentRepository: AttachmentRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByOwner: jest.fn(),
    save,
    delete: jest.fn(),
  };
  const findProductById = jest.fn();
  const productRepository: ProductRepository = {
    findById: findProductById,
    findAll: jest.fn(),
    findByCategoryId: jest.fn(),
    findByStoreId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const findWarrantyById = jest.fn();
  const warrantyRepository: WarrantyRepository = {
    findById: findWarrantyById,
    findAll: jest.fn(),
    findByProductId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const findClaimById = jest.fn();
  const claimRepository: ClaimRepository = {
    findById: findClaimById,
    findAll: jest.fn(),
    findByWarrantyId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const today = jest.fn().mockReturnValue(TODAY);
  const clock: Clock = { today };
  const generate = jest.fn().mockReturnValue(GENERATED_ID);
  const idGenerator: IdGenerator = { generate };
  const useCase = new CreateAttachmentUseCase({
    attachmentRepository,
    productRepository,
    warrantyRepository,
    claimRepository,
    clock,
    idGenerator,
  });
  return {
    save,
    findProductById,
    findWarrantyById,
    findClaimById,
    today,
    generate,
    useCase,
  };
}

describe('CreateAttachmentUseCase', () => {
  test('crea el adjunto de un producto: valida el dueño, genera id y fecha, guarda y devuelve', async () => {
    const { save, findProductById, findWarrantyById, findClaimById, today, generate, useCase } =
      createDoubles();
    findProductById.mockResolvedValue(existingProduct());

    const created = await useCase.execute(validProductInput());

    expect(findProductById).toHaveBeenCalledTimes(1);
    expect(findProductById).toHaveBeenCalledWith('product-taladro');
    expect(findWarrantyById).not.toHaveBeenCalled();
    expect(findClaimById).not.toHaveBeenCalled();
    expect(today).toHaveBeenCalledTimes(1);
    expect(generate).toHaveBeenCalledTimes(1);

    const expected = createAttachment({
      ...validProductInput(),
      id: GENERATED_ID,
      createdAt: TODAY,
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
    expect(created).toEqual(expected);
    expect(created.id).toBe(GENERATED_ID);
    expect(created.createdAt).toBe(TODAY);
  });

  test('crea el adjunto de una garantía: valida mediante WarrantyRepository', async () => {
    const { save, findProductById, findWarrantyById, findClaimById, useCase } =
      createDoubles();
    findWarrantyById.mockResolvedValue(existingWarranty());
    const input = inputForOwner('warranty', 'warranty-refri');

    const created = await useCase.execute(input);

    expect(findWarrantyById).toHaveBeenCalledTimes(1);
    expect(findWarrantyById).toHaveBeenCalledWith('warranty-refri');
    expect(findProductById).not.toHaveBeenCalled();
    expect(findClaimById).not.toHaveBeenCalled();

    const expected = createAttachment({ ...input, id: GENERATED_ID, createdAt: TODAY });
    expect(save).toHaveBeenCalledWith(expected);
    expect(created).toEqual(expected);
  });

  test('crea el adjunto de una reclamación: valida mediante ClaimRepository', async () => {
    const { save, findProductById, findWarrantyById, findClaimById, useCase } =
      createDoubles();
    findClaimById.mockResolvedValue(existingClaim());
    const input = inputForOwner('claim', 'claim-puerta-rota');

    const created = await useCase.execute(input);

    expect(findClaimById).toHaveBeenCalledTimes(1);
    expect(findClaimById).toHaveBeenCalledWith('claim-puerta-rota');
    expect(findProductById).not.toHaveBeenCalled();
    expect(findWarrantyById).not.toHaveBeenCalled();

    const expected = createAttachment({ ...input, id: GENERATED_ID, createdAt: TODAY });
    expect(save).toHaveBeenCalledWith(expected);
    expect(created).toEqual(expected);
  });

  test.each([
    {
      ownerType: 'product' as const,
      ownerId: 'product-taladro',
      entity: 'Product',
      findKey: 'findProductById' as const,
    },
    {
      ownerType: 'warranty' as const,
      ownerId: 'warranty-refri',
      entity: 'Warranty',
      findKey: 'findWarrantyById' as const,
    },
    {
      ownerType: 'claim' as const,
      ownerId: 'claim-puerta-rota',
      entity: 'Claim',
      findKey: 'findClaimById' as const,
    },
  ])(
    'lanza NotFoundError ($entity) y no guarda cuando el dueño $ownerType no existe',
    async ({ ownerType, ownerId, entity, findKey }) => {
      const doubles = createDoubles();
      doubles[findKey].mockResolvedValue(null);

      let thrown: unknown;
      try {
        await doubles.useCase.execute(inputForOwner(ownerType, ownerId));
      } catch (error) {
        thrown = error;
      }

      expect(thrown).toBeInstanceOf(NotFoundError);
      expect((thrown as NotFoundError).entity).toBe(entity);
      expect((thrown as NotFoundError).id).toBe(ownerId);
      expect(doubles.save).not.toHaveBeenCalled();
    },
  );

  test('propaga el DomainValidationError de la factoría antes de consultar el dueño y sin guardar', async () => {
    const { save, findProductById, findWarrantyById, findClaimById, useCase } =
      createDoubles();
    const invalidInput: CreateAttachmentInput = {
      ...validProductInput(),
      // MIME no permitido: solo se admite image/* o application/pdf.
      mimeType: 'text/plain',
    };

    let thrown: unknown;
    try {
      await useCase.execute(invalidInput);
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
    const { save, findProductById, useCase } = createDoubles();
    findProductById.mockResolvedValue(existingProduct());
    const failure = new Error('fallo de escritura del almacenamiento');
    save.mockRejectedValue(failure);

    await expect(useCase.execute(validProductInput())).rejects.toBe(failure);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
