import type { Category } from '../../../../src/categories/domain/entities/category.entity';
import type { CategoryRepository } from '../../../../src/categories/domain/repositories/category.repository';
import { ListCategoriesUseCase } from '../../../../src/categories/application/use-cases/list-categories.use-case';

/** Categoría de usuario válida. */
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

/** Categoría del sistema válida. */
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

/** Doble de `CategoryRepository`: solo importa el método consultado. */
function createCategoryRepositoryDouble(): {
  repository: CategoryRepository;
  findAll: jest.Mock;
} {
  const findAll = jest.fn();
  const repository: CategoryRepository = {
    findById: jest.fn(),
    findAll,
    save: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
  };
  return { repository, findAll };
}

describe('ListCategoriesUseCase', () => {
  test('devuelve el listado completo del repositorio sin transformarlo', async () => {
    const { repository, findAll } = createCategoryRepositoryDouble();
    const categories = [systemCategory(), userCategory()];
    findAll.mockResolvedValue(categories);
    const useCase = new ListCategoriesUseCase({ categoryRepository: repository });

    const result = await useCase.execute();

    expect(findAll).toHaveBeenCalledTimes(1);
    expect(result).toEqual(categories);
  });

  test('devuelve el array vacío cuando no hay categorías', async () => {
    const { repository, findAll } = createCategoryRepositoryDouble();
    findAll.mockResolvedValue([]);
    const useCase = new ListCategoriesUseCase({ categoryRepository: repository });

    await expect(useCase.execute()).resolves.toEqual([]);
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findAll } = createCategoryRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findAll.mockRejectedValue(failure);
    const useCase = new ListCategoriesUseCase({ categoryRepository: repository });

    await expect(useCase.execute()).rejects.toBe(failure);
  });
});
