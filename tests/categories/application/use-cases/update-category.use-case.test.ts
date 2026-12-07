import {
  createCategory,
  type Category,
} from '../../../../src/categories/domain/entities/category.entity';
import type { CategoryRepository } from '../../../../src/categories/domain/repositories/category.repository';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import {
  ConflictError,
  NotFoundError,
} from '../../../../src/shared/application/errors/application.errors';
import { UpdateCategoryUseCase } from '../../../../src/categories/application/use-cases/update-category.use-case';

/** Categoría de usuario válida, como la rehidrataría el repositorio. */
function userCategory(): Category {
  return {
    id: 'category-user-herramientas',
    name: 'Herramientas',
    icon: 'wrench.and.screwdriver',
    color: '#FF9500',
    defaultWarrantyMonths: 12,
    isSystem: false,
    createdAt: '2026-12-01',
  };
}

/** Categoría del sistema, como la dejan las semillas. */
function systemCategory(): Category {
  return {
    id: 'category-system-electronica',
    name: 'Electrónica',
    icon: 'tv',
    color: '#5856D6',
    defaultWarrantyMonths: 12,
    isSystem: true,
    createdAt: '2026-01-01',
  };
}

/** Doble de `CategoryRepository`: solo importa `findById`/`save`. */
function createCategoryRepositoryDouble(): {
  repository: CategoryRepository;
  findById: jest.Mock;
  save: jest.Mock;
} {
  const findById = jest.fn();
  const save = jest.fn().mockResolvedValue(undefined);
  const repository: CategoryRepository = {
    findById,
    findAll: jest.fn(),
    save,
    delete: jest.fn(),
  };
  return { repository, findById, save };
}

describe('UpdateCategoryUseCase', () => {
  test('aplica cambios parciales, conserva identidad/fecha/isSystem, guarda y devuelve la entidad', async () => {
    const { repository, findById, save } = createCategoryRepositoryDouble();
    const existing = userCategory();
    findById.mockResolvedValue(existing);
    const useCase = new UpdateCategoryUseCase({ categoryRepository: repository });

    const updated = await useCase.execute({
      id: existing.id,
      changes: { name: 'Bricolaje', defaultWarrantyMonths: 24 },
    });

    expect(findById).toHaveBeenCalledTimes(1);
    expect(findById).toHaveBeenCalledWith(existing.id);

    const expected = createCategory({
      ...existing,
      name: 'Bricolaje',
      defaultWarrantyMonths: 24,
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
    expect(updated).toEqual(expected);
    expect(updated.id).toBe(existing.id);
    expect(updated.isSystem).toBe(false);
    expect(updated.createdAt).toBe(existing.createdAt);
    expect(updated.icon).toBe(existing.icon);
    expect(updated.color).toBe(existing.color);
  });

  test('lanza NotFoundError y no guarda cuando la categoría no existe', async () => {
    const { repository, findById, save } = createCategoryRepositoryDouble();
    findById.mockResolvedValue(null);
    const useCase = new UpdateCategoryUseCase({ categoryRepository: repository });

    let thrown: unknown;
    try {
      await useCase.execute({ id: 'category-inexistente', changes: { name: 'X' } });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Category');
    expect((thrown as NotFoundError).id).toBe('category-inexistente');
    expect(save).not.toHaveBeenCalled();
  });

  test('lanza ConflictError y no guarda para una categoría del sistema', async () => {
    const { repository, findById, save } = createCategoryRepositoryDouble();
    const system = systemCategory();
    findById.mockResolvedValue(system);
    const useCase = new UpdateCategoryUseCase({ categoryRepository: repository });

    let thrown: unknown;
    try {
      await useCase.execute({ id: system.id, changes: { name: 'Hackeada' } });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ConflictError);
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga el DomainValidationError de la factoría sin envolver y sin guardar', async () => {
    const { repository, findById, save } = createCategoryRepositoryDouble();
    findById.mockResolvedValue(userCategory());
    const useCase = new UpdateCategoryUseCase({ categoryRepository: repository });

    let thrown: unknown;
    try {
      await useCase.execute({
        id: userCategory().id,
        changes: { color: 'red' },
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('color');
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga sin envolver el error del repositorio al guardar', async () => {
    const { repository, findById, save } = createCategoryRepositoryDouble();
    findById.mockResolvedValue(userCategory());
    const failure = new Error('fallo de escritura del almacenamiento');
    save.mockRejectedValue(failure);
    const useCase = new UpdateCategoryUseCase({ categoryRepository: repository });

    await expect(
      useCase.execute({ id: userCategory().id, changes: { name: 'Bricolaje' } }),
    ).rejects.toBe(failure);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
