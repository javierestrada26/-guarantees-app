import type { Category } from '../../domain/entities/category.entity';
import type { CategoryRepository } from '../../domain/repositories/category.repository';

/** Dependencias de `ListCategoriesUseCase`. */
export interface ListCategoriesUseCaseDependencies {
  readonly categoryRepository: CategoryRepository;
}

/**
 * Lista todas las categorías.
 *
 * Devuelve el resultado del repositorio tal cual: no añade ordenamiento,
 * filtros ni paginación (fuera del alcance de esta spec).
 */
export class ListCategoriesUseCase {
  private readonly categoryRepository: CategoryRepository;

  constructor({ categoryRepository }: ListCategoriesUseCaseDependencies) {
    this.categoryRepository = categoryRepository;
  }

  async execute(): Promise<readonly Category[]> {
    return this.categoryRepository.findAll();
  }
}
