import type { Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../../../src/warranties/domain/repositories/warranty.repository';
import { ListWarrantiesByProductUseCase } from '../../../../src/warranties/application/use-cases/list-warranties-by-product.use-case';

/** Garantía del producto consultado. */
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

/** Doble de `WarrantyRepository`: solo importa el método consultado. */
function createWarrantyRepositoryDouble(): {
  repository: WarrantyRepository;
  findByProductId: jest.Mock;
} {
  const findByProductId = jest.fn();
  const repository: WarrantyRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByProductId,
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findByProductId };
}

describe('ListWarrantiesByProductUseCase', () => {
  test('devuelve las garantías del producto directamente del repositorio', async () => {
    const { repository, findByProductId } = createWarrantyRepositoryDouble();
    const warranties = [productWarranty()];
    findByProductId.mockResolvedValue(warranties);
    const useCase = new ListWarrantiesByProductUseCase({ warrantyRepository: repository });

    const result = await useCase.execute('product-taladro');

    expect(findByProductId).toHaveBeenCalledTimes(1);
    expect(findByProductId).toHaveBeenCalledWith('product-taladro');
    expect(result).toEqual(warranties);
  });

  test('devuelve el array vacío sin comprobar si el producto existe', async () => {
    const { repository, findByProductId } = createWarrantyRepositoryDouble();
    findByProductId.mockResolvedValue([]);
    const useCase = new ListWarrantiesByProductUseCase({ warrantyRepository: repository });

    await expect(useCase.execute('product-inexistente')).resolves.toEqual([]);
    expect(findByProductId).toHaveBeenCalledWith('product-inexistente');
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findByProductId } = createWarrantyRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findByProductId.mockRejectedValue(failure);
    const useCase = new ListWarrantiesByProductUseCase({ warrantyRepository: repository });

    await expect(useCase.execute('cualquier-id')).rejects.toBe(failure);
  });
});
