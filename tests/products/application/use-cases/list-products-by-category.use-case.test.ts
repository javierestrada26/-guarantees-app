import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import { ListProductsByCategoryUseCase } from '../../../../src/products/application/use-cases/list-products-by-category.use-case';

/** Producto de la categoría consultada. */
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

/** Doble de `ProductRepository`: solo importa el método consultado. */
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

describe('ListProductsByCategoryUseCase', () => {
  test('devuelve los productos de la categoría directamente del repositorio', async () => {
    const { repository, findByCategoryId } = createProductRepositoryDouble();
    const products = [categoryProduct()];
    findByCategoryId.mockResolvedValue(products);
    const useCase = new ListProductsByCategoryUseCase({ productRepository: repository });

    const result = await useCase.execute('category-user-herramientas');

    expect(findByCategoryId).toHaveBeenCalledTimes(1);
    expect(findByCategoryId).toHaveBeenCalledWith('category-user-herramientas');
    expect(result).toEqual(products);
  });

  test('devuelve el array vacío sin comprobar si la categoría existe', async () => {
    const { repository, findByCategoryId } = createProductRepositoryDouble();
    findByCategoryId.mockResolvedValue([]);
    const useCase = new ListProductsByCategoryUseCase({ productRepository: repository });

    await expect(useCase.execute('category-inexistente')).resolves.toEqual([]);
    expect(findByCategoryId).toHaveBeenCalledWith('category-inexistente');
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findByCategoryId } = createProductRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findByCategoryId.mockRejectedValue(failure);
    const useCase = new ListProductsByCategoryUseCase({ productRepository: repository });

    await expect(useCase.execute('cualquier-id')).rejects.toBe(failure);
  });
});
