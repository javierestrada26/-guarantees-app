import type { Category } from '../../../../src/categories/domain/entities/category.entity';
import type { CategoryRepository } from '../../../../src/categories/domain/repositories/category.repository';
import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import { ConflictError } from '../../../../src/shared/application/errors/application.errors';
import { DeleteCategoryUseCase } from '../../../../src/categories/application/use-cases/delete-category.use-case';

/** Categoría de usuario válida, como la rehidrataría el repositorio. */
function userCategory(): Category {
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

/** Categoría del sistema, como la dejan las semillas. */
function systemCategory(): Category {
  return {
    id: 'category-system-electronica',
    name: 'Electrónica',
    icon: 'tv',
    color: '#5856D6',
    defaultWarrantyMonths: 12,
    isSystem: true,
    createdAt: '2026-01-01',
  };
}

/** Producto mínimo asociado a la categoría de usuario. */
function categoryProduct(): Product {
  return {
    id: 'product-taladro',
    name: 'Taladro percutor',
    categoryId: 'category-user-herramientas',
    purchaseDate: '2026-11-15',
    createdAt: '2026-11-15',
    updatedAt: '2026-11-15',
  };
}

/** Doble de `CategoryRepository`: solo importan `findById`/`delete`. */
function createCategoryRepositoryDouble(): {
  repository: CategoryRepository;
  findById: jest.Mock;
  delete: jest.Mock;
} {
  const findById = jest.fn();
  const remove = jest.fn().mockResolvedValue(undefined);
  const repository: CategoryRepository = {
    findById,
    findAll: jest.fn(),
    save: jest.fn(),
    delete: remove,
  };
  return { repository, findById, delete: remove };
}

/** Doble de `ProductRepository`: solo importa `findByCategoryId`. */
function createProductRepositoryDouble(): {
  repository: ProductRepository;
  findByCategoryId: jest.Mock;
} {
  const findByCategoryId = jest.fn();
  const repository: ProductRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByCategoryId,
    findByStoreId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findByCategoryId };
}

describe('DeleteCategoryUseCase', () => {
  test('termina sin error ni consultas adicionales cuando la categoría no existe', async () => {
    const { repository, findById, delete: remove } =
      createCategoryRepositoryDouble();
    const { repository: productRepository, findByCategoryId } =
      createProductRepositoryDouble();
    findById.mockResolvedValue(null);
    const useCase = new DeleteCategoryUseCase({
      categoryRepository: repository,
      productRepository,
    });

    await expect(useCase.execute('category-inexistente')).resolves.toBeUndefined();

    expect(findById).toHaveBeenCalledWith('category-inexistente');
    expect(findByCategoryId).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  test('lanza ConflictError y no borra para una categoría del sistema', async () => {
    const { repository, findById, delete: remove } =
      createCategoryRepositoryDouble();
    const { repository: productRepository, findByCategoryId } =
      createProductRepositoryDouble();
    const system = systemCategory();
    findById.mockResolvedValue(system);
    const useCase = new DeleteCategoryUseCase({
      categoryRepository: repository,
      productRepository,
    });

    await expect(useCase.execute(system.id)).rejects.toBeInstanceOf(
      ConflictError,
    );

    expect(findByCategoryId).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  test('lanza ConflictError y no borra cuando tiene productos asociados', async () => {
    const { repository, findById, delete: remove } =
      createCategoryRepositoryDouble();
    const { repository: productRepository, findByCategoryId } =
      createProductRepositoryDouble();
    const category = userCategory();
    findById.mockResolvedValue(category);
    findByCategoryId.mockResolvedValue([categoryProduct()]);
    const useCase = new DeleteCategoryUseCase({
      categoryRepository: repository,
      productRepository,
    });

    await expect(useCase.execute(category.id)).rejects.toBeInstanceOf(
      ConflictError,
    );

    expect(findByCategoryId).toHaveBeenCalledWith(category.id);
    expect(remove).not.toHaveBeenCalled();
  });

  test('borra la categoría sin productos asociados', async () => {
    const { repository, findById, delete: remove } =
      createCategoryRepositoryDouble();
    const { repository: productRepository, findByCategoryId } =
      createProductRepositoryDouble();
    const category = userCategory();
    findById.mockResolvedValue(category);
    findByCategoryId.mockResolvedValue([]);
    const useCase = new DeleteCategoryUseCase({
      categoryRepository: repository,
      productRepository,
    });

    await expect(useCase.execute(category.id)).resolves.toBeUndefined();

    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(category.id);
  });

  test('propaga sin envolver el error del repositorio al borrar', async () => {
    const { repository, findById, delete: remove } =
      createCategoryRepositoryDouble();
    const { repository: productRepository, findByCategoryId } =
      createProductRepositoryDouble();
    const category = userCategory();
    findById.mockResolvedValue(category);
    findByCategoryId.mockResolvedValue([]);
    const failure = new Error('fallo de escritura del almacenamiento');
    remove.mockRejectedValue(failure);
    const useCase = new DeleteCategoryUseCase({
      categoryRepository: repository,
      productRepository,
    });

    await expect(useCase.execute(category.id)).rejects.toBe(failure);
  });
});
