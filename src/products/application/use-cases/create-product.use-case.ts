import { createProduct, type Product } from '../../domain/entities/product.entity';
import type { ProductRepository } from '../../domain/repositories/product.repository';
import type { CategoryRepository } from '../../../categories/domain/repositories/category.repository';
import type { StoreRepository } from '../../../stores/domain/repositories/store.repository';
import type { Clock } from '../../../shared/domain/services/clock';
import type { IdGenerator } from '../../../shared/domain/services/id-generator';
import { NotFoundError } from '../../../shared/application/errors/application.errors';

/**
 * Datos de un producto nuevo. El llamador no controla `id`, `createdAt` ni
 * `updatedAt`: los fija el caso de uso con sus puertos.
 */
export type CreateProductInput = Omit<Product, 'id' | 'createdAt' | 'updatedAt'>;

/**
 * Crea un producto.
 *
 * - Genera `id` con `IdGenerator`; `createdAt` y `updatedAt` proceden de
 *   la misma llamada a `Clock.today()`.
 * - Construye y valida la entidad con `createProduct`; sus
 *   `DomainValidationError` se propagan sin envolver y en ese caso no se
 *   consulta ningún puerto de referencia.
 * - Comprueba que `categoryId` existe mediante `CategoryRepository`.
 * - Si `storeId` tiene valor, comprueba que existe mediante
 *   `StoreRepository`.
 * - Lanza `NotFoundError` para cualquier referencia ausente y no ejecuta
 *   `save`.
 * - Devuelve la entidad construida (el repositorio persiste con
 *   `save(entity): Promise<void>`, no se relee).
 */
/** Dependencias de `CreateProductUseCase`. */
export interface CreateProductUseCaseDependencies {
  readonly productRepository: ProductRepository;
  readonly categoryRepository: CategoryRepository;
  readonly storeRepository: StoreRepository;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
}

export class CreateProductUseCase {
  private readonly productRepository: ProductRepository;
  private readonly categoryRepository: CategoryRepository;
  private readonly storeRepository: StoreRepository;
  private readonly clock: Clock;
  private readonly idGenerator: IdGenerator;

  constructor({
    productRepository,
    categoryRepository,
    storeRepository,
    clock,
    idGenerator,
  }: CreateProductUseCaseDependencies) {
    this.productRepository = productRepository;
    this.categoryRepository = categoryRepository;
    this.storeRepository = storeRepository;
    this.clock = clock;
    this.idGenerator = idGenerator;
  }

  async execute(input: CreateProductInput): Promise<Product> {
    const today = this.clock.today();
    const product = createProduct({
      ...input,
      id: this.idGenerator.generate(),
      createdAt: today,
      updatedAt: today,
    });

    const category = await this.categoryRepository.findById(product.categoryId);
    if (category === null) {
      throw new NotFoundError('Category', product.categoryId);
    }

    if (product.storeId !== undefined) {
      const store = await this.storeRepository.findById(product.storeId);
      if (store === null) {
        throw new NotFoundError('Store', product.storeId);
      }
    }

    await this.productRepository.save(product);
    return product;
  }
}
