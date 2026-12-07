import type { Store } from '../../../../src/stores/domain/entities/store.entity';
import type { StoreRepository } from '../../../../src/stores/domain/repositories/store.repository';
import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import { ConflictError } from '../../../../src/shared/application/errors/application.errors';
import { DeleteStoreUseCase } from '../../../../src/stores/application/use-cases/delete-store.use-case';

/** Tienda válida, como la rehidrataría el repositorio. */
function existingStore(): Store {
  return {
    id: 'store-ferreteria-central',
    name: 'Ferretería Central',
    website: 'https://ferreteria-central.example.com',
    phone: '+34 600 111 222',
    createdAt: '2026-11-20',
  };
}

/** Producto mínimo asociado a la tienda. */
function storeProduct(): Product {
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

/** Doble de `StoreRepository`: solo importan `findById`/`delete`. */
function createStoreRepositoryDouble(): {
  repository: StoreRepository;
  findById: jest.Mock;
  delete: jest.Mock;
} {
  const findById = jest.fn();
  const remove = jest.fn().mockResolvedValue(undefined);
  const repository: StoreRepository = {
    findById,
    findAll: jest.fn(),
    save: jest.fn(),
    delete: remove,
  };
  return { repository, findById, delete: remove };
}

/** Doble de `ProductRepository`: solo importa `findByStoreId`. */
function createProductRepositoryDouble(): {
  repository: ProductRepository;
  findByStoreId: jest.Mock;
} {
  const findByStoreId = jest.fn();
  const repository: ProductRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByCategoryId: jest.fn(),
    findByStoreId,
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findByStoreId };
}

describe('DeleteStoreUseCase', () => {
  test('termina sin error ni consultas adicionales cuando la tienda no existe', async () => {
    const { repository, findById, delete: remove } =
      createStoreRepositoryDouble();
    const { repository: productRepository, findByStoreId } =
      createProductRepositoryDouble();
    findById.mockResolvedValue(null);
    const useCase = new DeleteStoreUseCase({
      storeRepository: repository,
      productRepository,
    });

    await expect(useCase.execute('store-inexistente')).resolves.toBeUndefined();

    expect(findById).toHaveBeenCalledWith('store-inexistente');
    expect(findByStoreId).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  test('lanza ConflictError y no borra cuando tiene productos asociados', async () => {
    const { repository, findById, delete: remove } =
      createStoreRepositoryDouble();
    const { repository: productRepository, findByStoreId } =
      createProductRepositoryDouble();
    const store = existingStore();
    findById.mockResolvedValue(store);
    findByStoreId.mockResolvedValue([storeProduct()]);
    const useCase = new DeleteStoreUseCase({
      storeRepository: repository,
      productRepository,
    });

    await expect(useCase.execute(store.id)).rejects.toBeInstanceOf(
      ConflictError,
    );

    expect(findByStoreId).toHaveBeenCalledWith(store.id);
    expect(remove).not.toHaveBeenCalled();
  });

  test('borra la tienda sin productos asociados', async () => {
    const { repository, findById, delete: remove } =
      createStoreRepositoryDouble();
    const { repository: productRepository, findByStoreId } =
      createProductRepositoryDouble();
    const store = existingStore();
    findById.mockResolvedValue(store);
    findByStoreId.mockResolvedValue([]);
    const useCase = new DeleteStoreUseCase({
      storeRepository: repository,
      productRepository,
    });

    await expect(useCase.execute(store.id)).resolves.toBeUndefined();

    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(store.id);
  });

  test('propaga sin envolver el error del repositorio al borrar', async () => {
    const { repository, findById, delete: remove } =
      createStoreRepositoryDouble();
    const { repository: productRepository, findByStoreId } =
      createProductRepositoryDouble();
    const store = existingStore();
    findById.mockResolvedValue(store);
    findByStoreId.mockResolvedValue([]);
    const failure = new Error('fallo de escritura del almacenamiento');
    remove.mockRejectedValue(failure);
    const useCase = new DeleteStoreUseCase({
      storeRepository: repository,
      productRepository,
    });

    await expect(useCase.execute(store.id)).rejects.toBe(failure);
  });
});
