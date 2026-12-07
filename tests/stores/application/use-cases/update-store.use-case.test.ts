import type { Store } from '../../../../src/stores/domain/entities/store.entity';
import type { StoreRepository } from '../../../../src/stores/domain/repositories/store.repository';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import { UpdateStoreUseCase } from '../../../../src/stores/application/use-cases/update-store.use-case';

/** Tienda válida, como la rehidrataría el repositorio. */
function existingStore(): Store {
  return {
    id: 'store-ferreteria-central',
    name: 'Ferretería Central',
    website: 'https://ferreteria-central.example.com',
    phone: '+34 600 111 222',
    email: 'hola@ferreteria-central.example.com',
    address: 'Calle Mayor 5',
    createdAt: '2026-11-20',
  };
}

/** Doble de `StoreRepository`: solo importan `findById`/`save`. */
function createStoreRepositoryDouble(): {
  repository: StoreRepository;
  findById: jest.Mock;
  save: jest.Mock;
} {
  const findById = jest.fn();
  const save = jest.fn().mockResolvedValue(undefined);
  const repository: StoreRepository = {
    findById,
    findAll: jest.fn(),
    save,
    delete: jest.fn(),
  };
  return { repository, findById, save };
}

describe('UpdateStoreUseCase', () => {
  test('aplica cambios parciales conservando id, createdAt y el resto de campos', async () => {
    const { repository, findById, save } = createStoreRepositoryDouble();
    const store = existingStore();
    findById.mockResolvedValue(store);
    const useCase = new UpdateStoreUseCase({ storeRepository: repository });

    const updated = await useCase.execute({
      id: store.id,
      changes: { name: 'Ferretería Central Norte', phone: '+34 600 999 888' },
    });

    expect(findById).toHaveBeenCalledTimes(1);
    expect(findById).toHaveBeenCalledWith(store.id);

    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(updated);
    expect(updated).toEqual({
      id: store.id,
      name: 'Ferretería Central Norte',
      website: store.website,
      phone: '+34 600 999 888',
      email: store.email,
      address: store.address,
      createdAt: store.createdAt,
    });
  });

  test('borra un campo opcional cuando el cambio es una cadena vacía', async () => {
    const { repository, findById, save } = createStoreRepositoryDouble();
    const store = existingStore();
    findById.mockResolvedValue(store);
    const useCase = new UpdateStoreUseCase({ storeRepository: repository });

    const updated = await useCase.execute({
      id: store.id,
      changes: { phone: '' },
    });

    expect(updated.phone).toBeUndefined();
    expect(save).toHaveBeenCalledWith(updated);
  });

  test('lanza NotFoundError y no guarda cuando la tienda no existe', async () => {
    const { repository, findById, save } = createStoreRepositoryDouble();
    findById.mockResolvedValue(null);
    const useCase = new UpdateStoreUseCase({ storeRepository: repository });

    let thrown: unknown;
    try {
      await useCase.execute({ id: 'store-inexistente', changes: { name: 'X' } });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Store');
    expect((thrown as NotFoundError).id).toBe('store-inexistente');
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga el DomainValidationError de la factoría sin envolver y sin guardar', async () => {
    const { repository, findById, save } = createStoreRepositoryDouble();
    findById.mockResolvedValue(existingStore());
    const useCase = new UpdateStoreUseCase({ storeRepository: repository });

    let thrown: unknown;
    try {
      await useCase.execute({
        id: existingStore().id,
        changes: { name: '   ' },
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('name');
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga sin envolver el error del repositorio al guardar', async () => {
    const { repository, findById, save } = createStoreRepositoryDouble();
    findById.mockResolvedValue(existingStore());
    const failure = new Error('fallo de escritura del almacenamiento');
    save.mockRejectedValue(failure);
    const useCase = new UpdateStoreUseCase({ storeRepository: repository });

    await expect(
      useCase.execute({ id: existingStore().id, changes: { name: 'Otro' } }),
    ).rejects.toBe(failure);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
