import {
  createCategory,
  type Category,
} from '../../../../src/categories/domain/entities/category.entity';
import type { CategoryRepository } from '../../../../src/categories/domain/repositories/category.repository';
import type { Clock } from '../../../../src/shared/domain/services/clock';
import type { IdGenerator } from '../../../../src/shared/domain/services/id-generator';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import {
  CreateCategoryUseCase,
  type CreateCategoryInput,
} from '../../../../src/categories/application/use-cases/create-category.use-case';

/** Fecha que devuelve el doble de `Clock`. */
const TODAY = '2026-12-06';

/** Identificador que devuelve el doble de `IdGenerator`. */
const GENERATED_ID = 'category-user-jardin';

/** Datos de entrada válidos; cada prueba los ajusta lo que necesita. */
function validInput(): CreateCategoryInput {
  return {
    name: 'Jardín',
    icon: 'leaf',
    color: '#34C759',
    defaultWarrantyMonths: 6,
  };
}

/** Dobles de los tres puertos del caso de uso. */
function createDoubles(): {
  repository: CategoryRepository;
  save: jest.Mock;
  today: jest.Mock;
  generate: jest.Mock;
  clock: Clock;
  idGenerator: IdGenerator;
} {
  const save = jest.fn().mockResolvedValue(undefined);
  const repository: CategoryRepository = {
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

describe('CreateCategoryUseCase', () => {
  test('genera id y fecha con los puertos, fija isSystem false, guarda y devuelve la entidad', async () => {
    const { repository, save, today, generate, clock, idGenerator } = createDoubles();
    const useCase = new CreateCategoryUseCase({
      categoryRepository: repository,
      clock,
      idGenerator,
    });

    const created = await useCase.execute(validInput());

    expect(generate).toHaveBeenCalledTimes(1);
    expect(today).toHaveBeenCalledTimes(1);

    const expected = createCategory({
      ...validInput(),
      id: GENERATED_ID,
      isSystem: false,
      createdAt: TODAY,
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
    expect(created).toEqual(expected);
    expect(created.isSystem).toBe(false);
    expect(created.id).toBe(GENERATED_ID);
    expect(created.createdAt).toBe(TODAY);
  });

  test('fija isSystem false aunque el llamador lo incluya en la entrada', async () => {
    const { repository, save, clock, idGenerator } = createDoubles();
    const useCase = new CreateCategoryUseCase({
      categoryRepository: repository,
      clock,
      idGenerator,
    });
    const rogueInput = { ...validInput(), isSystem: true } as CreateCategoryInput;

    const created = await useCase.execute(rogueInput);

    expect(created.isSystem).toBe(false);
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ isSystem: false }),
    );
  });

  test('propaga el DomainValidationError de la factoría sin envolver y sin guardar', async () => {
    const { repository, save, clock, idGenerator } = createDoubles();
    const useCase = new CreateCategoryUseCase({
      categoryRepository: repository,
      clock,
      idGenerator,
    });
    const invalidInput: CreateCategoryInput = {
      ...validInput(),
      color: 'red',
    };

    let thrown: unknown;
    try {
      await useCase.execute(invalidInput);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('color');
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga sin envolver el error del repositorio al guardar', async () => {
    const { repository, save, clock, idGenerator } = createDoubles();
    const failure = new Error('fallo de escritura del almacenamiento');
    save.mockRejectedValue(failure);
    const useCase = new CreateCategoryUseCase({
      categoryRepository: repository,
      clock,
      idGenerator,
    });

    await expect(useCase.execute(validInput())).rejects.toBe(failure);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
