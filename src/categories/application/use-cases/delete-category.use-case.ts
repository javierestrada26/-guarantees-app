import type { CategoryRepository } from '../../domain/repositories/category.repository';
import type { ProductRepository } from '../../../products/domain/repositories/product.repository';
import { ConflictError } from '../../../shared/application/errors/application.errors';

/**
 * Elimina una categoría de usuario.
 *
 * - Termina sin error si la categoría no existe (idempotencia): no consulta
 *   productos ni ejecuta borrados.
 * - Lanza `ConflictError` si es una categoría del sistema: son recursos de
 *   solo lectura y solo proceden de `SYSTEM_CATEGORY_SEEDS`.
 * - Lanza `ConflictError` si tiene al menos un producto asociado: el
 *   borrado con dependencias sería destructivo e inesperado.
 * - Ejecuta `delete` únicamente cuando la categoría existe, no es del
 *   sistema y no está en uso. Los errores de los puertos se propagan sin
 *   envolver.
 */
/** Dependencias de `DeleteCategoryUseCase`. */
export interface DeleteCategoryUseCaseDependencies {
  readonly categoryRepository: CategoryRepository;
  readonly productRepository: ProductRepository;
}

export class DeleteCategoryUseCase {
  private readonly categoryRepository: CategoryRepository;
  private readonly productRepository: ProductRepository;

  constructor({
    categoryRepository,
    productRepository,
  }: DeleteCategoryUseCaseDependencies) {
    this.categoryRepository = categoryRepository;
    this.productRepository = productRepository;
  }

  async execute(id: string): Promise<void> {
    const existing = await this.categoryRepository.findById(id);
    if (existing === null) {
      return;
    }
    if (existing.isSystem) {
      throw new ConflictError(
        `La categoría '${existing.name}' (id '${id}') es del sistema y no puede eliminarse.`,
      );
    }

    const products = await this.productRepository.findByCategoryId(id);
    if (products.length > 0) {
      throw new ConflictError(
        `La categoría '${existing.name}' (id '${id}') tiene ${products.length} producto(s) asociado(s) y no puede eliminarse.`,
      );
    }

    await this.categoryRepository.delete(id);
  }
}
