import {
  updateProduct,
  type Product,
} from '../../../../src/products/domain/entities/product.entity';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import type { Category } from '../../../../src/categories/domain/entities/category.entity';
import type { CategoryRepository } from '../../../../src/categories/domain/repositories/category.repository';
import type { Store } from '../../../../src/stores/domain/entities/store.entity';
import type { StoreRepository } from '../../../../src/stores/domain/repositories/store.repository';
import type { Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../../../src/warranties/domain/repositories/warranty.repository';
import type { Clock } from '../../../../src/shared/domain/services/clock';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import {
  ConflictError,
  NotFoundError,
} from '../../../../src/shared/application/errors/application.errors';
import { UpdateProductUseCase } from '../../../../src/products/application/use-cases/update-product.use-case';

/** Fecha que devuelve el doble de `Clock`. */
const TODAY = '2026-12-06';

/** Producto persistido, como lo rehidrataría el repositorio. */
function existingProduct(): Product {
  return {
    id: 'product-taladro',
    name: 'Taladro percutor',
    categoryId: 'category-user-herramientas',
    storeId: 'store-ferreteria-central',
    purchaseDate: '2026-11-15',
    createdAt: '2026-11-15',
    updatedAt: '2026-11-15',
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

/** Segunda tienda, para cambios de tienda. */
function otherStore(): Store {
  return {
    id: 'store-marketplace-online',
    name: 'Marketplace Online',
    createdAt: '2026-11-22',
  };
}

/** Garantía del producto, iniciada después de su fecha de compra. */
function productWarranty(): Warranty {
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

/** Dobles de los cinco puertos del caso de uso. */
function createDoubles(): {
  productRepository: ProductRepository;
  findById: jest.Mock;
  save: jest.Mock;
  categoryRepository: CategoryRepository;
  findCategoryById: jest.Mock;
  storeRepository: StoreRepository;
  findStoreById: jest.Mock;
  warrantyRepository: WarrantyRepository;
  findByProductId: jest.Mock;
  today: jest.Mock;
  clock: Clock;
} {
  const findById = jest.fn();
  const save = jest.fn().mockResolvedValue(undefined);
  const productRepository: ProductRepository = {
    findById,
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
  const findByProductId = jest.fn();
  const warrantyRepository: WarrantyRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByProductId,
    save: jest.fn(),
    delete: jest.fn(),
  };
  const today = jest.fn().mockReturnValue(TODAY);
  const clock: Clock = { today };
  return {
    productRepository,
    findById,
    save,
    categoryRepository,
    findCategoryById,
    storeRepository,
    findStoreById,
    warrantyRepository,
    findByProductId,
    today,
    clock,
  };
}

describe('UpdateProductUseCase', () => {
  test('aplica los cambios, revalida referencias sin cambiar, fija updatedAt con Clock y guarda', async () => {
    const {
      productRepository,
      findById,
      save,
      categoryRepository,
      findCategoryById,
      storeRepository,
      findStoreById,
      warrantyRepository,
      findByProductId,
      clock,
    } = createDoubles();
    findById.mockResolvedValue(existingProduct());
    findCategoryById.mockResolvedValue(existingCategory());
    findStoreById.mockResolvedValue(existingStore());
    const useCase = new UpdateProductUseCase({
      productRepository,
      categoryRepository,
      storeRepository,
      warrantyRepository,
      clock,
    });

    const updated = await useCase.execute({
      id: 'product-taladro',
      changes: { name: 'Taladro percutor pro' },
    });

    // Valida categoría y tienda aunque sus ids no hayan cambiado.
    expect(findCategoryById).toHaveBeenCalledWith('category-user-herramientas');
    expect(findStoreById).toHaveBeenCalledWith('store-ferreteria-central');

    const expected = updateProduct(existingProduct(), {
      name: 'Taladro percutor pro',
      updatedAt: TODAY,
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
    expect(updated).toEqual(expected);
    expect(updated.createdAt).toBe('2026-11-15');
    expect(updated.updatedAt).toBe(TODAY);
    // Sin cambio de purchaseDate no consulta garantías.
    expect(findByProductId).not.toHaveBeenCalled();
  });

  test('cambia la tienda y valida la nueva referencia', async () => {
    const {
      productRepository,
      findById,
      save,
      categoryRepository,
      findCategoryById,
      storeRepository,
      findStoreById,
      warrantyRepository,
      clock,
    } = createDoubles();
    findById.mockResolvedValue(existingProduct());
    findCategoryById.mockResolvedValue(existingCategory());
    findStoreById.mockResolvedValue(otherStore());
    const useCase = new UpdateProductUseCase({
      productRepository,
      categoryRepository,
      storeRepository,
      warrantyRepository,
      clock,
    });

    const updated = await useCase.execute({
      id: 'product-taladro',
      changes: { storeId: 'store-marketplace-online' },
    });

    expect(findStoreById).toHaveBeenCalledWith('store-marketplace-online');
    expect(updated.storeId).toBe('store-marketplace-online');
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(updated);
  });

  test('lanza NotFoundError y no guarda cuando la categoría resultante no existe', async () => {
    const {
      productRepository,
      findById,
      save,
      categoryRepository,
      findCategoryById,
      storeRepository,
      warrantyRepository,
      clock,
    } = createDoubles();
    findById.mockResolvedValue(existingProduct());
    findCategoryById.mockResolvedValue(null);
    const useCase = new UpdateProductUseCase({
      productRepository,
      categoryRepository,
      storeRepository,
      warrantyRepository,
      clock,
    });

    let thrown: unknown;
    try {
      await useCase.execute({
        id: 'product-taladro',
        changes: { categoryId: 'category-inexistente' },
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Category');
    expect((thrown as NotFoundError).id).toBe('category-inexistente');
    expect(save).not.toHaveBeenCalled();
  });

  test('lanza NotFoundError y no guarda cuando la tienda resultante no existe', async () => {
    const {
      productRepository,
      findById,
      save,
      categoryRepository,
      findCategoryById,
      storeRepository,
      findStoreById,
      warrantyRepository,
      clock,
    } = createDoubles();
    findById.mockResolvedValue(existingProduct());
    findCategoryById.mockResolvedValue(existingCategory());
    findStoreById.mockResolvedValue(null);
    const useCase = new UpdateProductUseCase({
      productRepository,
      categoryRepository,
      storeRepository,
      warrantyRepository,
      clock,
    });

    let thrown: unknown;
    try {
      await useCase.execute({
        id: 'product-taladro',
        changes: { storeId: 'store-inexistente' },
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Store');
    expect((thrown as NotFoundError).id).toBe('store-inexistente');
    expect(save).not.toHaveBeenCalled();
  });

  test('lanza ConflictError y no guarda si el nuevo purchaseDate invalida una garantía', async () => {
    const {
      productRepository,
      findById,
      save,
      categoryRepository,
      findCategoryById,
      storeRepository,
      findStoreById,
      warrantyRepository,
      findByProductId,
      clock,
    } = createDoubles();
    findById.mockResolvedValue(existingProduct());
    findCategoryById.mockResolvedValue(existingCategory());
    findStoreById.mockResolvedValue(existingStore());
    findByProductId.mockResolvedValue([productWarranty()]);
    const useCase = new UpdateProductUseCase({
      productRepository,
      categoryRepository,
      storeRepository,
      warrantyRepository,
      clock,
    });

    let thrown: unknown;
    try {
      await useCase.execute({
        id: 'product-taladro',
        changes: { purchaseDate: '2026-12-01' },
      });
    } catch (error) {
      thrown = error;
    }

    expect(findByProductId).toHaveBeenCalledTimes(1);
    expect(findByProductId).toHaveBeenCalledWith('product-taladro');
    expect(thrown).toBeInstanceOf(ConflictError);
    expect(save).not.toHaveBeenCalled();
  });

  test('acepta un purchaseDate anterior que mantiene válidas las garantías', async () => {
    const {
      productRepository,
      findById,
      save,
      categoryRepository,
      findCategoryById,
      storeRepository,
      findStoreById,
      warrantyRepository,
      findByProductId,
      clock,
    } = createDoubles();
    findById.mockResolvedValue(existingProduct());
    findCategoryById.mockResolvedValue(existingCategory());
    findStoreById.mockResolvedValue(existingStore());
    findByProductId.mockResolvedValue([productWarranty()]);
    const useCase = new UpdateProductUseCase({
      productRepository,
      categoryRepository,
      storeRepository,
      warrantyRepository,
      clock,
    });

    const updated = await useCase.execute({
      id: 'product-taladro',
      changes: { purchaseDate: '2026-11-01' },
    });

    expect(findByProductId).toHaveBeenCalledTimes(1);
    expect(updated.purchaseDate).toBe('2026-11-01');
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(updated);
  });

  test('lanza NotFoundError y no consulta nada más cuando el producto no existe', async () => {
    const {
      productRepository,
      findById,
      save,
      categoryRepository,
      findCategoryById,
      storeRepository,
      warrantyRepository,
      clock,
    } = createDoubles();
    findById.mockResolvedValue(null);
    const useCase = new UpdateProductUseCase({
      productRepository,
      categoryRepository,
      storeRepository,
      warrantyRepository,
      clock,
    });

    let thrown: unknown;
    try {
      await useCase.execute({ id: 'product-inexistente', changes: { name: 'X' } });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Product');
    expect((thrown as NotFoundError).id).toBe('product-inexistente');
    expect(findCategoryById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga el DomainValidationError de la factoría sin consultar referencias ni guardar', async () => {
    const {
      productRepository,
      findById,
      save,
      categoryRepository,
      findCategoryById,
      storeRepository,
      warrantyRepository,
      clock,
    } = createDoubles();
    findById.mockResolvedValue(existingProduct());
    const useCase = new UpdateProductUseCase({
      productRepository,
      categoryRepository,
      storeRepository,
      warrantyRepository,
      clock,
    });

    let thrown: unknown;
    try {
      await useCase.execute({
        id: 'product-taladro',
        changes: { name: '   ' },
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('name');
    expect(findCategoryById).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga sin envolver el error del repositorio al guardar', async () => {
    const {
      productRepository,
      findById,
      save,
      categoryRepository,
      findCategoryById,
      storeRepository,
      findStoreById,
      warrantyRepository,
      clock,
    } = createDoubles();
    findById.mockResolvedValue(existingProduct());
    findCategoryById.mockResolvedValue(existingCategory());
    findStoreById.mockResolvedValue(existingStore());
    const failure = new Error('fallo de escritura del almacenamiento');
    save.mockRejectedValue(failure);
    const useCase = new UpdateProductUseCase({
      productRepository,
      categoryRepository,
      storeRepository,
      warrantyRepository,
      clock,
    });

    await expect(
      useCase.execute({ id: 'product-taladro', changes: { name: 'Otro' } }),
    ).rejects.toBe(failure);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
