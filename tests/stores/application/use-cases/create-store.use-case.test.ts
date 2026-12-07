import {
  createStore,
  type Store,
} from '../../../../src/stores/domain/entities/store.entity';
import type { StoreRepository } from '../../../../src/stores/domain/repositories/store.repository';
import type { Clock } from '../../../../src/shared/domain/services/clock';
import type { IdGenerator } from '../../../../src/shared/domain/services/id-generator';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import {
  CreateStoreUseCase,
  type CreateStoreInput,
} from '../../../../src/stores/application/use-cases/create-store.use-case';

/** Fecha que devuelve el doble de `Clock`. */
const TODAY = '2026-12-06';

/** Identificador que devuelve el doble de `IdGenerator`. */
const GENERATED_ID = 'store-ferreteria-norte';

/** Entrada válida con todos los campos opcionales. */
function fullInput(): CreateStoreInput {
  return {
    name: 'Ferretería Norte',
    website: 'https://ferreteria-norte.example.com',
    phone: '+34 600 333 444',
    email: 'hola@ferreteria-norte.example.com',
    address: 'Calle Mayor 5',
  };
}

/** Dobles de los tres puertos del caso de uso. */
function createDoubles(): {
  repository: StoreRepository;
  save: jest.Mock;
  today: jest.Mock;
  generate: jest.Mock;
  clock: Clock;
  idGenerator: IdGenerator;
} {
  const save = jest.fn().mockResolvedValue(undefined);
  const repository: StoreRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    save,
    delete: jest.fn(),
  };
  const today = jest.fn().mockReturnValue(TODAY);
  const clock: Clock = { today };
  const generate = jest.fn().mockReturnValue(GENERATED_ID);
  const idGenerator: IdGenerator = { generate };
  return { repository, save, today, generate, clock, idGenerator };
}

describe('CreateStoreUseCase', () => {
  test('genera id y fecha con los puertos, construye con la factoría, guarda y devuelve la entidad', async () => {
    const { repository, save, today, generate, clock, idGenerator } =
      createDoubles();
    const useCase = new CreateStoreUseCase({
      storeRepository: repository,
      clock,
      idGenerator,
    });

    const created = await useCase.execute(fullInput());

    expect(generate).toHaveBeenCalledTimes(1);
    expect(today).toHaveBeenCalledTimes(1);

    const expected = createStore({
      ...fullInput(),
      id: GENERATED_ID,
      createdAt: TODAY,
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
    expect(created).toEqual(expected);
    expect(created.id).toBe(GENERATED_ID);
    expect(created.createdAt).toBe(TODAY);
  });

  test('crea una tienda mínima (solo nombre) con la misma identidad y fecha', async () => {
    const { repository, save, clock, idGenerator } = createDoubles();
    const useCase = new CreateStoreUseCase({
      storeRepository: repository,
      clock,
      idGenerator,
    });
    const input: CreateStoreInput = { name: 'Marketplace Online' };

    const created = await useCase.execute(input);

    const expected: Store = createStore({
      ...input,
      id: GENERATED_ID,
      createdAt: TODAY,
    });
    expect(save).toHaveBeenCalledWith(expected);
    expect(created).toEqual(expected);
  });

  test('propaga el DomainValidationError de la factoría sin envolver y sin guardar', async () => {
    const { repository, save, clock, idGenerator } = createDoubles();
    const useCase = new CreateStoreUseCase({
      storeRepository: repository,
      clock,
      idGenerator,
    });
    const invalidInput: CreateStoreInput = { name: '   ' };

    let thrown: unknown;
    try {
      await useCase.execute(invalidInput);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('name');
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga sin envolver el error del repositorio al guardar', async () => {
    const { repository, save, clock, idGenerator } = createDoubles();
    const failure = new Error('fallo de escritura del almacenamiento');
    save.mockRejectedValue(failure);
    const useCase = new CreateStoreUseCase({
      storeRepository: repository,
      clock,
      idGenerator,
    });

    await expect(useCase.execute(fullInput())).rejects.toBe(failure);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
