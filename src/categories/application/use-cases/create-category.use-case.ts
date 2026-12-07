import { createCategory, type Category } from '../../domain/entities/category.entity';
import type { CategoryRepository } from '../../domain/repositories/category.repository';
import type { Clock } from '../../../shared/domain/services/clock';
import type { IdGenerator } from '../../../shared/domain/services/id-generator';

/**
 * Datos de una categoría nueva. El llamador no controla `id`, `isSystem` ni
 * `createdAt`: los fija el caso de uso con sus puertos.
 */
export type CreateCategoryInput = Omit<Category, 'id' | 'isSystem' | 'createdAt'>;

/**
 * Crea una categoría de usuario.
 *
 * - Genera `id` con `IdGenerator` y `createdAt` con `Clock`.
 * - Fija siempre `isSystem = false`: las categorías protegidas solo pueden
 *   proceder de `SYSTEM_CATEGORY_SEEDS`, nunca del llamador.
 * - Construye y valida la entidad con `createCategory`; sus
 *   `DomainValidationError` se propagan sin envolver y en ese caso no se
 *   ejecuta `save`.
 * - Devuelve la entidad construida (el repositorio persiste con
 *   `save(entity): Promise<void>`, no se relee).
 */
/** Dependencias de `CreateCategoryUseCase`. */
export interface CreateCategoryUseCaseDependencies {
  readonly categoryRepository: CategoryRepository;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
}

export class CreateCategoryUseCase {
  private readonly categoryRepository: CategoryRepository;
  private readonly clock: Clock;
  private readonly idGenerator: IdGenerator;

  constructor({
    categoryRepository,
    clock,
    idGenerator,
  }: CreateCategoryUseCaseDependencies) {
    this.categoryRepository = categoryRepository;
    this.clock = clock;
    this.idGenerator = idGenerator;
  }

  async execute(input: CreateCategoryInput): Promise<Category> {
    const category = createCategory({
      ...input,
      id: this.idGenerator.generate(),
      isSystem: false,
      createdAt: this.clock.today(),
    });

    await this.categoryRepository.save(category);
    return category;
  }
}
