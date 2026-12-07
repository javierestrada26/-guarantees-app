import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import { GetProductByIdUseCase } from '../../../../src/products/application/use-cases/get-product-by-id.use-case';

/** Producto válido, como lo rehidrataría el repositorio. */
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

/** Doble de `ProductRepository`: solo importan los métodos consultados. */
function createProductRepositoryDouble(): {
  repository: ProductRepository;
  findById: jest.Mock;
} {
  const findById = jest.fn();
  const repository: ProductRepository = {
    findById,
    findAll: jest.fn(),
    findByCategoryId: jest.fn(),
    findByStoreId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findById };
}

describe('GetProductByIdUseCase', () => {
  test('devuelve el producto encontrado por el repositorio', async () => {
    const { repository, findById } = createProductRepositoryDouble();
    const product = existingProduct();
    findById.mockResolvedValue(product);
    const useCase = new GetProductByIdUseCase({ productRepository: repository });

    const found = await useCase.execute('product-taladro');

    expect(findById).toHaveBeenCalledTimes(1);
    expect(findById).toHaveBeenCalledWith('product-taladro');
    expect(found).toEqual(product);
  });

  test('devuelve null cuando el producto no existe', async () => {
    const { repository, findById } = createProductRepositoryDouble();
    findById.mockResolvedValue(null);
    const useCase = new GetProductByIdUseCase({ productRepository: repository });

    await expect(useCase.execute('product-inexistente')).resolves.toBeNull();
    expect(findById).toHaveBeenCalledWith('product-inexistente');
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findById } = createProductRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findById.mockRejectedValue(failure);
    const useCase = new GetProductByIdUseCase({ productRepository: repository });

    await expect(useCase.execute('cualquier-id')).rejects.toBe(failure);
  });
});
