import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import { ListProductsByStoreUseCase } from '../../../../src/products/application/use-cases/list-products-by-store.use-case';

/** Producto de la tienda consultada. */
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

/** Doble de `ProductRepository`: solo importa el método consultado. */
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

describe('ListProductsByStoreUseCase', () => {
  test('devuelve los productos de la tienda directamente del repositorio', async () => {
    const { repository, findByStoreId } = createProductRepositoryDouble();
    const products = [storeProduct()];
    findByStoreId.mockResolvedValue(products);
    const useCase = new ListProductsByStoreUseCase({ productRepository: repository });

    const result = await useCase.execute('store-ferreteria-central');

    expect(findByStoreId).toHaveBeenCalledTimes(1);
    expect(findByStoreId).toHaveBeenCalledWith('store-ferreteria-central');
    expect(result).toEqual(products);
  });

  test('devuelve el array vacío sin comprobar si la tienda existe', async () => {
    const { repository, findByStoreId } = createProductRepositoryDouble();
    findByStoreId.mockResolvedValue([]);
    const useCase = new ListProductsByStoreUseCase({ productRepository: repository });

    await expect(useCase.execute('store-inexistente')).resolves.toEqual([]);
    expect(findByStoreId).toHaveBeenCalledWith('store-inexistente');
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findByStoreId } = createProductRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findByStoreId.mockRejectedValue(failure);
    const useCase = new ListProductsByStoreUseCase({ productRepository: repository });

    await expect(useCase.execute('cualquier-id')).rejects.toBe(failure);
  });
});
