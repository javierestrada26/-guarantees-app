import {
  createWarranty,
  type Warranty,
} from '../../../../src/warranties/domain/entities/warranty.entity';
import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { WarrantyRepository } from '../../../../src/warranties/domain/repositories/warranty.repository';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import type { Clock } from '../../../../src/shared/domain/services/clock';
import type { IdGenerator } from '../../../../src/shared/domain/services/id-generator';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import {
  CreateWarrantyUseCase,
  type CreateWarrantyInput,
} from '../../../../src/warranties/application/use-cases/create-warranty.use-case';

/** Fecha que devuelve el doble de `Clock`. */
const TODAY = '2026-12-06';

/** Identificador que devuelve el doble de `IdGenerator`. */
const GENERATED_ID = 'warranty-fabricante-taladro-nuevo';

/** Producto existente: aporta la fecha de compra para validar la garantía. */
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

/** Entrada válida de creación. */
function validInput(): CreateWarrantyInput {
  return {
    productId: 'product-taladro',
    type: 'manufacturer',
    provider: 'Bosch',
    startDate: '2026-11-20',
    durationMonths: 12,
    policyNumber: 'BOS-2026-114529',
    coverage: 'Defectos de fabricación',
    contactPhone: '+52 55 1234 5678',
    contactEmail: 'garantias@bosch.mx',
  };
}

/** Dobles de los cuatro puertos del caso de uso. */
function createDoubles(): {
  warrantyRepository: WarrantyRepository;
  save: jest.Mock;
  productRepository: ProductRepository;
  findProductById: jest.Mock;
  today: jest.Mock;
  generate: jest.Mock;
  clock: Clock;
  idGenerator: IdGenerator;
} {
  const save = jest.fn().mockResolvedValue(undefined);
  const warrantyRepository: WarrantyRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByProductId: jest.fn(),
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
  const today = jest.fn().mockReturnValue(TODAY);
  const clock: Clock = { today };
  const generate = jest.fn().mockReturnValue(GENERATED_ID);
  const idGenerator: IdGenerator = { generate };
  return {
    warrantyRepository,
    save,
    productRepository,
    findProductById,
    today,
    generate,
    clock,
    idGenerator,
  };
}

describe('CreateWarrantyUseCase', () => {
  test('crea la garantía con una sola fecha para createdAt/updatedAt, valida el producto, guarda y devuelve', async () => {
    const {
      warrantyRepository,
      productRepository,
      findProductById,
      save,
      today,
      generate,
      clock,
      idGenerator,
    } = createDoubles();
    findProductById.mockResolvedValue(existingProduct());
    const useCase = new CreateWarrantyUseCase({
      warrantyRepository,
      productRepository,
      clock,
      idGenerator,
    });

    const created = await useCase.execute(validInput());

    expect(findProductById).toHaveBeenCalledTimes(1);
    expect(findProductById).toHaveBeenCalledWith('product-taladro');
    expect(generate).toHaveBeenCalledTimes(1);
    expect(today).toHaveBeenCalledTimes(1);

    const expected = createWarranty(
      {
        ...validInput(),
        id: GENERATED_ID,
        isArchived: false,
        createdAt: TODAY,
        updatedAt: TODAY,
      },
      existingProduct().purchaseDate,
    );
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
    expect(created).toEqual(expected);
    expect(created.endDate).toBe('2027-11-20');
    expect(created.createdAt).toBe(TODAY);
    expect(created.updatedAt).toBe(TODAY);
  });

  test('fija siempre isArchived = false: la garantía nace sin archivar', async () => {
    const {
      warrantyRepository,
      save,
      productRepository,
      findProductById,
      clock,
      idGenerator,
    } = createDoubles();
    findProductById.mockResolvedValue(existingProduct());
    const useCase = new CreateWarrantyUseCase({
      warrantyRepository,
      productRepository,
      clock,
      idGenerator,
    });

    const created = await useCase.execute(validInput());

    expect(created.isArchived).toBe(false);
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ isArchived: false }),
    );
  });

  test('lanza NotFoundError y no genera identidad, fechas ni guardado cuando el producto no existe', async () => {
    const {
      warrantyRepository,
      save,
      productRepository,
      findProductById,
      today,
      generate,
      clock,
      idGenerator,
    } = createDoubles();
    findProductById.mockResolvedValue(null);
    const useCase = new CreateWarrantyUseCase({
      warrantyRepository,
      productRepository,
      clock,
      idGenerator,
    });

    let thrown: unknown;
    try {
      await useCase.execute(validInput());
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Product');
    expect((thrown as NotFoundError).id).toBe('product-taladro');
    expect(generate).not.toHaveBeenCalled();
    expect(today).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga el DomainValidationError de la factoría sin guardar', async () => {
    const {
      warrantyRepository,
      save,
      productRepository,
      findProductById,
      clock,
      idGenerator,
    } = createDoubles();
    findProductById.mockResolvedValue(existingProduct());
    const useCase = new CreateWarrantyUseCase({
      warrantyRepository,
      productRepository,
      clock,
      idGenerator,
    });
    const invalidInput: CreateWarrantyInput = {
      ...validInput(),
      // Anterior a la fecha de compra del producto (2026-11-15).
      startDate: '2026-11-10',
    };

    let thrown: unknown;
    try {
      await useCase.execute(invalidInput);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('startDate');
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga sin envolver el error del repositorio al guardar', async () => {
    const {
      warrantyRepository,
      save,
      productRepository,
      findProductById,
      clock,
      idGenerator,
    } = createDoubles();
    findProductById.mockResolvedValue(existingProduct());
    const failure = new Error('fallo de escritura del almacenamiento');
    save.mockRejectedValue(failure);
    const useCase = new CreateWarrantyUseCase({
      warrantyRepository,
      productRepository,
      clock,
      idGenerator,
    });

    await expect(useCase.execute(validInput())).rejects.toBe(failure);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
