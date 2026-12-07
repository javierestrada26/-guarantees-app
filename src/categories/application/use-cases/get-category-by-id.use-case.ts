import type { Category } from '../../domain/entities/category.entity';
import type { CategoryRepository } from '../../domain/repositories/category.repository';

/** Dependencias de `GetCategoryByIdUseCase`. */
export interface GetCategoryByIdUseCaseDependencies {
  readonly categoryRepository: CategoryRepository;
}

/**
 * Consulta la categoría con el identificador indicado.
 *
 * La ausencia es un estado normal de una consulta: se representa con
 * `null`, no con `NotFoundError` (ese error es de los comandos, que no
 * pueden continuar sin su entidad). Devuelve directamente el resultado del
 * repositorio, sin validaciones adicionales.
 */
export class GetCategoryByIdUseCase {
  private readonly categoryRepository: CategoryRepository;

  constructor({ categoryRepository }: GetCategoryByIdUseCaseDependencies) {
    this.categoryRepository = categoryRepository;
  }

  async execute(id: string): Promise<Category | null> {
    return this.categoryRepository.findById(id);
  }
}
