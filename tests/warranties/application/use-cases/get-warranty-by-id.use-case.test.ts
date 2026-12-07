import type { Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../../../src/warranties/domain/repositories/warranty.repository';
import { GetWarrantyByIdUseCase } from '../../../../src/warranties/application/use-cases/get-warranty-by-id.use-case';

/** Garantía válida, como la rehidrataría el repositorio. */
function existingWarranty(): Warranty {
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

/** Doble de `WarrantyRepository`: solo importan los métodos consultados. */
function createWarrantyRepositoryDouble(): {
  repository: WarrantyRepository;
  findById: jest.Mock;
} {
  const findById = jest.fn();
  const repository: WarrantyRepository = {
    findById,
    findAll: jest.fn(),
    findByProductId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findById };
}

describe('GetWarrantyByIdUseCase', () => {
  test('devuelve la garantía encontrada por el repositorio', async () => {
    const { repository, findById } = createWarrantyRepositoryDouble();
    const warranty = existingWarranty();
    findById.mockResolvedValue(warranty);
    const useCase = new GetWarrantyByIdUseCase({ warrantyRepository: repository });

    const found = await useCase.execute('warranty-fabricante-taladro');

    expect(findById).toHaveBeenCalledTimes(1);
    expect(findById).toHaveBeenCalledWith('warranty-fabricante-taladro');
    expect(found).toEqual(warranty);
  });

  test('devuelve null cuando la garantía no existe', async () => {
    const { repository, findById } = createWarrantyRepositoryDouble();
    findById.mockResolvedValue(null);
    const useCase = new GetWarrantyByIdUseCase({ warrantyRepository: repository });

    await expect(useCase.execute('warranty-inexistente')).resolves.toBeNull();
    expect(findById).toHaveBeenCalledWith('warranty-inexistente');
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findById } = createWarrantyRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findById.mockRejectedValue(failure);
    const useCase = new GetWarrantyByIdUseCase({ warrantyRepository: repository });

    await expect(useCase.execute('cualquier-id')).rejects.toBe(failure);
  });
});
