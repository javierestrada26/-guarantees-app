import {
  createProduct,
  type Product,
} from '../../../../src/products/domain/entities/product.entity';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import type { Category } from '../../../../src/categories/domain/entities/category.entity';
import type { CategoryRepository } from '../../../../src/categories/domain/repositories/category.repository';
import type { Store } from '../../../../src/stores/domain/entities/store.entity';
import type { StoreRepository } from '../../../../src/stores/domain/repositories/store.repository';
import type { Clock } from '../../../../src/shared/domain/services/clock';
import type { IdGenerator } from '../../../../src/shared/domain/services/id-generator';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import {
  CreateProductUseCase,
  type CreateProductInput,
} from '../../../../src/products/application/use-cases/create-product.use-case';

/** Fecha que devuelve el doble de `Clock`. */
const TODAY = '2026-12-06';

/** Identificador que devuelve el doble de `IdGenerator`. */
const GENERATED_ID = 'product-taladro-nuevo';

/** Entrada válida con tienda asociada. */
function validInput(): CreateProductInput {
  return {
    name: 'Taladro percutor',
    brand: 'Bosch',
    categoryId: 'category-user-herramientas',
    storeId: 'store-ferreteria-central',
    purchaseDate: '2026-11-15',
  };
}

/** Categoría existente. */
function existingCategory(): Category {
  return {
    id: 'category-user-herramientas',
    name: 'Herramientas',
    icon: 'wrench.and.screwdriver',
    color: '#FF9500',
    defaultWarrantyMonths: 12,
    isSystem: false,
    createdAt: '2026-12-01',
  };
}

/** Tienda existente. */
function existingStore(): Store {
  return {
    id: 'store-ferreteria-central',
    name: 'Ferretería Central',
    createdAt: '2026-11-20',
  };
}

/** Dobles de los cinco puertos del caso de uso. */
function createDoubles(): {
  productRepository: ProductRepository;
  save: jest.Mock;
  categoryRepository: CategoryRepository;
  findCategoryById: jest.Mock;
  storeRepository: StoreRepository;
  findStoreById: jest.Mock;
  today: jest.Mock;
  generate: jest.Mock;
  clock: Clock;
  idGenerator: IdGenerator;
} {
  const save = jest.fn().mockResolvedValue(undefined);
  const productRepository: ProductRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByCategoryId: jest.fn(),
    findByStoreId: jest.fn(),
    save,
    delete: jest.fn(),
  };
  const findCategoryById = jest.fn();
  const categoryRepository: CategoryRepository = {
    findById: findCategoryById,
    findAll: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const findStoreById = jest.fn();
  const storeRepository: StoreRepository = {
    findById: findStoreById,
    findAll: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  const today = jest.fn().mockReturnValue(TODAY);
  const clock: Clock = { today };
  const generate = jest.fn().mockReturnValue(GENERATED_ID);
  const idGenerator: IdGenerator = { generate };
  return {
    productRepository,
    save,
    categoryRepository,
    findCategoryById,
    storeRepository,
    findStoreById,
    today,
    generate,
    clock,
    idGenerator,
  };
}

describe('CreateProductUseCase', () => {
  test('crea el producto con una sola fecha para createdAt/updatedAt, valida referencias, guarda y devuelve', async () => {
    const {
      productRepository,
      save,
      categoryRepository,
      findCategoryById,
      storeRepository,
      findStoreById,
      today,
      generate,
      clock,
      idGenerator,
    } = createDoubles();
    findCategoryById.mockResolvedValue(existingCategory());
    findStoreById.mockResolvedValue(existingStore());
    const useCase = new CreateProductUseCase({
      productRepository,
      categoryRepository,
      storeRepository,
      clock,
      idGenerator,
    });

    const created = await useCase.execute(validInput());

    expect(generate).toHaveBeenCalledTimes(1);
    expect(today).toHaveBeenCalledTimes(1);
    expect(findCategoryById).toHaveBeenCalledWith('category-user-herramientas');
    expect(findStoreById).toHaveBeenCalledWith('store-ferreteria-central');

    const expected = createProduct({
      ...validInput(),
      id: GENERATED_ID,
      createdAt: TODAY,
      updatedAt: TODAY,
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
    expect(created).toEqual(expected);
    expect(created.createdAt).toBe(TODAY);
    expect(created.updatedAt).toBe(TODAY);
  });

  test('omite la validación de tienda cuando el producto no la tiene', async () => {
    const {
      productRepository,
      save,
      categoryRepository,
      findCategoryById,
      storeRepository,
      findStoreById,
      clock,
      idGenerator,
    } = createDoubles();
    findCategoryById.mockResolvedValue(existingCategory());
    const useCase = new CreateProductUseCase({
      productRepository,
      categoryRepository,
      storeRepository,
      clock,
      idGenerator,
    });
    const input: CreateProductInput = {
      name: 'Mochila técnica',
      categoryId: 'category-user-herramientas',
      purchaseDate: '2026-11-18',
    };

    const created = await useCase.execute(input);

    expect(findStoreById).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledTimes(1);
    expect(created.storeId).toBeUndefined();
  });

  test('lanza NotFoundError y no guarda cuando la categoría no existe', async () => {
    const {
      productRepository,
      save,
      categoryRepository,
      findCategoryById,
      storeRepository,
      findStoreById,
      clock,
      idGenerator,
    } = createDoubles();
    findCategoryById.mockResolvedValue(null);
    const useCase = new CreateProductUseCase({
      productRepository,
      categoryRepository,
      storeRepository,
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
    expect((thrown as NotFoundError).entity).toBe('Category');
    expect((thrown as NotFoundError).id).toBe('category-user-herramientas');
    expect(findStoreById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  test('lanza NotFoundError y no guarda cuando la tienda referenciada no existe', async () => {
    const {
      productRepository,
      save,
      categoryRepository,
      findCategoryById,
      storeRepository,
      findStoreById,
      clock,
      idGenerator,
    } = createDoubles();
    findCategoryById.mockResolvedValue(existingCategory());
    findStoreById.mockResolvedValue(null);
    const useCase = new CreateProductUseCase({
      productRepository,
      categoryRepository,
      storeRepository,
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
    expect((thrown as NotFoundError).entity).toBe('Store');
    expect((thrown as NotFoundError).id).toBe('store-ferreteria-central');
    expect(findStoreById).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga el DomainValidationError de la factoría sin consultar puertos ni guardar', async () => {
    const {
      productRepository,
      save,
      categoryRepository,
      findCategoryById,
      storeRepository,
      findStoreById,
      clock,
      idGenerator,
    } = createDoubles();
    const useCase = new CreateProductUseCase({
      productRepository,
      categoryRepository,
      storeRepository,
      clock,
      idGenerator,
    });
    const invalidInput: CreateProductInput = {
      ...validInput(),
      purchaseDate: '2026-02-30',
    };

    let thrown: unknown;
    try {
      await useCase.execute(invalidInput);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('purchaseDate');
    expect(findCategoryById).not.toHaveBeenCalled();
    expect(findStoreById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga sin envolver el error del repositorio al guardar', async () => {
    const {
      productRepository,
      save,
      categoryRepository,
      findCategoryById,
      storeRepository,
      findStoreById,
      clock,
      idGenerator,
    } = createDoubles();
    findCategoryById.mockResolvedValue(existingCategory());
    findStoreById.mockResolvedValue(existingStore());
    const failure = new Error('fallo de escritura del almacenamiento');
    save.mockRejectedValue(failure);
    const useCase = new CreateProductUseCase({
      productRepository,
      categoryRepository,
      storeRepository,
      clock,
      idGenerator,
    });

    await expect(useCase.execute(validInput())).rejects.toBe(failure);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
