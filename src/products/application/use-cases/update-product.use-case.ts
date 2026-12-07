import {
  updateProduct,
  type Product,
  type ProductChanges,
} from '../../domain/entities/product.entity';
import type { ProductRepository } from '../../domain/repositories/product.repository';
import type { CategoryRepository } from '../../../categories/domain/repositories/category.repository';
import type { StoreRepository } from '../../../stores/domain/repositories/store.repository';
import type { WarrantyRepository } from '../../../warranties/domain/repositories/warranty.repository';
import { daysBetween } from '../../../shared/domain/value-objects/iso-date.vo';
import type { Clock } from '../../../shared/domain/services/clock';
import {
  ConflictError,
  NotFoundError,
} from '../../../shared/application/errors/application.errors';

/**
 * Identificador y cambios parciales de un producto. El llamador no fija
 * `updatedAt`: lo asigna el caso de uso con `Clock`.
 */
export interface UpdateProductInput {
  readonly id: string;
  readonly changes: Omit<ProductChanges, 'updatedAt'>;
}

/**
 * Actualiza un producto.
 *
 * - Lanza `NotFoundError` si el producto no existe.
 * - Aplica los cambios con `updateProduct` (semántica de campos opcionales
 *   sin redefinir), conserva `createdAt` y fija `updatedAt` con `Clock`.
 * - Valida la categoría y la tienda opcional de la entidad resultante,
 *   aunque sus identificadores no hayan cambiado.
 * - Si `purchaseDate` cambia, consulta `WarrantyRepository.findByProductId`
 *   y lanza `ConflictError` si alguna garantía quedaría con `startDate`
 *   anterior a la nueva fecha de compra.
 * - Los `DomainValidationError` de `updateProduct` y los errores de los
 *   puertos se propagan sin envolver; en todos los fallos no se ejecuta
 *   `save`.
 * - Devuelve la entidad actualizada (el repositorio persiste con
 *   `save(entity): Promise<void>`, no se relee).
 */
/** Dependencias de `UpdateProductUseCase`. */
export interface UpdateProductUseCaseDependencies {
  readonly productRepository: ProductRepository;
  readonly categoryRepository: CategoryRepository;
  readonly storeRepository: StoreRepository;
  readonly warrantyRepository: WarrantyRepository;
  readonly clock: Clock;
}

export class UpdateProductUseCase {
  private readonly productRepository: ProductRepository;
  private readonly categoryRepository: CategoryRepository;
  private readonly storeRepository: StoreRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly clock: Clock;

  constructor({
    productRepository,
    categoryRepository,
    storeRepository,
    warrantyRepository,
    clock,
  }: UpdateProductUseCaseDependencies) {
    this.productRepository = productRepository;
    this.categoryRepository = categoryRepository;
    this.storeRepository = storeRepository;
    this.warrantyRepository = warrantyRepository;
    this.clock = clock;
  }

  async execute({ id, changes }: UpdateProductInput): Promise<Product> {
    const existing = await this.productRepository.findById(id);
    if (existing === null) {
      throw new NotFoundError('Product', id);
    }

    const updated = updateProduct(existing, {
      ...changes,
      updatedAt: this.clock.today(),
    });

    const category = await this.categoryRepository.findById(updated.categoryId);
    if (category === null) {
      throw new NotFoundError('Category', updated.categoryId);
    }

    if (updated.storeId !== undefined) {
      const store = await this.storeRepository.findById(updated.storeId);
      if (store === null) {
        throw new NotFoundError('Store', updated.storeId);
      }
    }

    if (updated.purchaseDate !== existing.purchaseDate) {
      const warranties = await this.warrantyRepository.findByProductId(id);
      for (const warranty of warranties) {
        if (daysBetween(updated.purchaseDate, warranty.startDate) < 0) {
          throw new ConflictError(
            `El cambio de 'purchaseDate' a '${updated.purchaseDate}' dejaría inválida la garantía '${warranty.id}': su fecha de inicio ('${warranty.startDate}') es anterior a la nueva fecha de compra.`,
          );
        }
      }
    }

    await this.productRepository.save(updated);
    return updated;
  }
}
