import type { Store } from '../../../../src/stores/domain/entities/store.entity';
import type { StoreRepository } from '../../../../src/stores/domain/repositories/store.repository';
import { GetStoreByIdUseCase } from '../../../../src/stores/application/use-cases/get-store-by-id.use-case';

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

/** Doble de `StoreRepository`: solo importan los métodos consultados. */
function createStoreRepositoryDouble(): {
  repository: StoreRepository;
  findById: jest.Mock;
  findAll: jest.Mock;
  save: jest.Mock;
  delete: jest.Mock;
} {
  const findById = jest.fn();
  const findAll = jest.fn();
  const save = jest.fn().mockResolvedValue(undefined);
  const remove = jest.fn().mockResolvedValue(undefined);
  const repository: StoreRepository = {
    findById,
    findAll,
    save,
    delete: remove,
  };
  return { repository, findById, findAll, save, delete: remove };
}

describe('GetStoreByIdUseCase', () => {
  test('devuelve la tienda encontrada por el repositorio', async () => {
    const { repository, findById } = createStoreRepositoryDouble();
    const store = existingStore();
    findById.mockResolvedValue(store);
    const useCase = new GetStoreByIdUseCase({ storeRepository: repository });

    const found = await useCase.execute('store-ferreteria-central');

    expect(findById).toHaveBeenCalledTimes(1);
    expect(findById).toHaveBeenCalledWith('store-ferreteria-central');
    expect(found).toEqual(store);
  });

  test('devuelve null cuando la tienda no existe', async () => {
    const { repository, findById } = createStoreRepositoryDouble();
    findById.mockResolvedValue(null);
    const useCase = new GetStoreByIdUseCase({ storeRepository: repository });

    await expect(useCase.execute('store-inexistente')).resolves.toBeNull();
    expect(findById).toHaveBeenCalledWith('store-inexistente');
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findById } = createStoreRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findById.mockRejectedValue(failure);
    const useCase = new GetStoreByIdUseCase({ storeRepository: repository });

    await expect(useCase.execute('cualquier-id')).rejects.toBe(failure);
  });
});
