import { createCategory, type Category } from '../../domain/entities/category.entity';
import type { CategoryRepository } from '../../domain/repositories/category.repository';
import {
  ConflictError,
  NotFoundError,
} from '../../../shared/application/errors/application.errors';

/** Identificador y cambios parciales aplicables a una categoría existente. */
export interface UpdateCategoryInput {
  readonly id: string;
  readonly changes: Partial<
    Pick<Category, 'name' | 'icon' | 'color' | 'defaultWarrantyMonths'>
  >;
}

/**
 * Actualiza una categoría de usuario.
 *
 * - Lanza `NotFoundError` si la categoría no existe.
 * - Lanza `ConflictError` si es una categoría del sistema: son recursos
 *   de solo lectura y solo proceden de `SYSTEM_CATEGORY_SEEDS`.
 * - Ambas comprobaciones ocurren antes de cualquier escritura.
 * - Conserva `id`, `isSystem` y `createdAt`, aplica los cambios y vuelve a
 *   validar la entidad completa con `createCategory`; sus
 *   `DomainValidationError` se propagan sin envolver y entonces no se
 *   ejecuta `save`.
 * - Devuelve la entidad actualizada (el repositorio persiste con
 *   `save(entity): Promise<void>`, no se relee).
 */
/** Dependencias de `UpdateCategoryUseCase`. */
export interface UpdateCategoryUseCaseDependencies {
  readonly categoryRepository: CategoryRepository;
}

export class UpdateCategoryUseCase {
  private readonly categoryRepository: CategoryRepository;

  constructor({ categoryRepository }: UpdateCategoryUseCaseDependencies) {
    this.categoryRepository = categoryRepository;
  }

  async execute({ id, changes }: UpdateCategoryInput): Promise<Category> {
    const existing = await this.categoryRepository.findById(id);
    if (existing === null) {
      throw new NotFoundError('Category', id);
    }
    if (existing.isSystem) {
      throw new ConflictError(
        `La categoría '${existing.name}' (id '${id}') es del sistema y no puede modificarse.`,
      );
    }

    const updated = createCategory({
      id: existing.id,
      name: changes.name ?? existing.name,
      icon: changes.icon ?? existing.icon,
      color: changes.color ?? existing.color,
      defaultWarrantyMonths:
        changes.defaultWarrantyMonths ?? existing.defaultWarrantyMonths,
      isSystem: existing.isSystem,
      createdAt: existing.createdAt,
    });

    await this.categoryRepository.save(updated);
    return updated;
  }
}
