import type { Store } from '../../../../src/stores/domain/entities/store.entity';
import type { StoreRepository } from '../../../../src/stores/domain/repositories/store.repository';
import { ListStoresUseCase } from '../../../../src/stores/application/use-cases/list-stores.use-case';

/** Tienda con datos de contacto completos. */
function ferreteriaStore(): Store {
  return {
    id: 'store-ferreteria-central',
    name: 'Ferretería Central',
    website: 'https://ferreteria-central.example.com',
    phone: '+34 600 111 222',
    createdAt: '2026-11-20',
  };
}

/** Tienda mínima, solo con nombre. */
function marketplaceStore(): Store {
  return {
    id: 'store-marketplace-online',
    name: 'Marketplace Online',
    createdAt: '2026-11-22',
  };
}

/** Doble de `StoreRepository`: solo importa el método consultado. */
function createStoreRepositoryDouble(): {
  repository: StoreRepository;
  findAll: jest.Mock;
} {
  const findAll = jest.fn();
  const repository: StoreRepository = {
    findById: jest.fn(),
    findAll,
    save: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
  };
  return { repository, findAll };
}

describe('ListStoresUseCase', () => {
  test('devuelve el listado completo del repositorio sin transformarlo', async () => {
    const { repository, findAll } = createStoreRepositoryDouble();
    const stores = [ferreteriaStore(), marketplaceStore()];
    findAll.mockResolvedValue(stores);
    const useCase = new ListStoresUseCase({ storeRepository: repository });

    const result = await useCase.execute();

    expect(findAll).toHaveBeenCalledTimes(1);
    expect(result).toEqual(stores);
  });

  test('devuelve el array vacío cuando no hay tiendas', async () => {
    const { repository, findAll } = createStoreRepositoryDouble();
    findAll.mockResolvedValue([]);
    const useCase = new ListStoresUseCase({ storeRepository: repository });

    await expect(useCase.execute()).resolves.toEqual([]);
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findAll } = createStoreRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findAll.mockRejectedValue(failure);
    const useCase = new ListStoresUseCase({ storeRepository: repository });

    await expect(useCase.execute()).rejects.toBe(failure);
  });
});
