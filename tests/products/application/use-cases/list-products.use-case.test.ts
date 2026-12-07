import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import { ListProductsUseCase } from '../../../../src/products/application/use-cases/list-products.use-case';

/** Producto con tienda asociada. */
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

/** Producto sin tienda asociada. */
function noStoreProduct(): Product {
  return {
    id: 'product-mochila',
    name: 'Mochila técnica',
    categoryId: 'category-user-otros',
    purchaseDate: '2026-11-18',
    createdAt: '2026-11-18',
    updatedAt: '2026-11-18',
  };
}

/** Doble de `ProductRepository`: solo importa el método consultado. */
function createProductRepositoryDouble(): {
  repository: ProductRepository;
  findAll: jest.Mock;
} {
  const findAll = jest.fn();
  const repository: ProductRepository = {
    findById: jest.fn(),
    findAll,
    findByCategoryId: jest.fn(),
    findByStoreId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findAll };
}

describe('ListProductsUseCase', () => {
  test('devuelve el listado completo del repositorio sin transformarlo', async () => {
    const { repository, findAll } = createProductRepositoryDouble();
    const products = [storeProduct(), noStoreProduct()];
    findAll.mockResolvedValue(products);
    const useCase = new ListProductsUseCase({ productRepository: repository });

    const result = await useCase.execute();

    expect(findAll).toHaveBeenCalledTimes(1);
    expect(result).toEqual(products);
  });

  test('devuelve el array vacío cuando no hay productos', async () => {
    const { repository, findAll } = createProductRepositoryDouble();
    findAll.mockResolvedValue([]);
    const useCase = new ListProductsUseCase({ productRepository: repository });

    await expect(useCase.execute()).resolves.toEqual([]);
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findAll } = createProductRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findAll.mockRejectedValue(failure);
    const useCase = new ListProductsUseCase({ productRepository: repository });

    await expect(useCase.execute()).rejects.toBe(failure);
  });
});
