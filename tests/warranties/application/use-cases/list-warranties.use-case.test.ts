import type { Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../../../src/warranties/domain/repositories/warranty.repository';
import { ListWarrantiesUseCase } from '../../../../src/warranties/application/use-cases/list-warranties.use-case';

/** Garantía activa de un producto. */
function activeWarranty(): Warranty {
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

/** Garantía archivada de otro producto. */
function archivedWarranty(): Warranty {
  return {
    id: 'warranty-tienda-mochila',
    productId: 'product-mochila',
    type: 'store',
    provider: 'Tienda Deportiva',
    startDate: '2026-11-15',
    durationMonths: 6,
    endDate: '2027-05-15',
    isArchived: true,
    createdAt: '2026-11-15',
    updatedAt: '2026-12-01',
  };
}

/** Doble de `WarrantyRepository`: solo importa el método consultado. */
function createWarrantyRepositoryDouble(): {
  repository: WarrantyRepository;
  findAll: jest.Mock;
} {
  const findAll = jest.fn();
  const repository: WarrantyRepository = {
    findById: jest.fn(),
    findAll,
    findByProductId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findAll };
}

describe('ListWarrantiesUseCase', () => {
  test('devuelve todas las garantías directamente del repositorio', async () => {
    const { repository, findAll } = createWarrantyRepositoryDouble();
    const warranties = [activeWarranty(), archivedWarranty()];
    findAll.mockResolvedValue(warranties);
    const useCase = new ListWarrantiesUseCase({ warrantyRepository: repository });

    const result = await useCase.execute();

    expect(findAll).toHaveBeenCalledTimes(1);
    expect(result).toEqual(warranties);
  });

  test('devuelve el array vacío cuando no hay garantías', async () => {
    const { repository, findAll } = createWarrantyRepositoryDouble();
    findAll.mockResolvedValue([]);
    const useCase = new ListWarrantiesUseCase({ warrantyRepository: repository });

    await expect(useCase.execute()).resolves.toEqual([]);
    expect(findAll).toHaveBeenCalledTimes(1);
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findAll } = createWarrantyRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findAll.mockRejectedValue(failure);
    const useCase = new ListWarrantiesUseCase({ warrantyRepository: repository });

    await expect(useCase.execute()).rejects.toBe(failure);
  });
});
