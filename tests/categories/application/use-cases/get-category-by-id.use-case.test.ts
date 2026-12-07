import type { Category } from '../../../../src/categories/domain/entities/category.entity';
import type { CategoryRepository } from '../../../../src/categories/domain/repositories/category.repository';
import { GetCategoryByIdUseCase } from '../../../../src/categories/application/use-cases/get-category-by-id.use-case';

/** Categoría válida, como la rehidrataría el repositorio. */
function existingCategory(): Category {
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

/** Doble de `CategoryRepository`: solo importan los métodos consultados. */
function createCategoryRepositoryDouble(): {
  repository: CategoryRepository;
  findById: jest.Mock;
  findAll: jest.Mock;
  save: jest.Mock;
  delete: jest.Mock;
} {
  const findById = jest.fn();
  const findAll = jest.fn();
  const save = jest.fn().mockResolvedValue(undefined);
  const remove = jest.fn().mockResolvedValue(undefined);
  const repository: CategoryRepository = {
    findById,
    findAll,
    save,
    delete: remove,
  };
  return { repository, findById, findAll, save, delete: remove };
}

describe('GetCategoryByIdUseCase', () => {
  test('devuelve la categoría encontrada por el repositorio', async () => {
    const { repository, findById } = createCategoryRepositoryDouble();
    const category = existingCategory();
    findById.mockResolvedValue(category);
    const useCase = new GetCategoryByIdUseCase({ categoryRepository: repository });

    const found = await useCase.execute('category-user-herramientas');

    expect(findById).toHaveBeenCalledTimes(1);
    expect(findById).toHaveBeenCalledWith('category-user-herramientas');
    expect(found).toEqual(category);
  });

  test('devuelve null cuando la categoría no existe', async () => {
    const { repository, findById } = createCategoryRepositoryDouble();
    findById.mockResolvedValue(null);
    const useCase = new GetCategoryByIdUseCase({ categoryRepository: repository });

    await expect(useCase.execute('category-inexistente')).resolves.toBeNull();
    expect(findById).toHaveBeenCalledWith('category-inexistente');
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findById } = createCategoryRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findById.mockRejectedValue(failure);
    const useCase = new GetCategoryByIdUseCase({ categoryRepository: repository });

    await expect(useCase.execute('cualquier-id')).rejects.toBe(failure);
  });
});
