import type { StoreRepository } from '../../domain/repositories/store.repository';
import type { ProductRepository } from '../../../products/domain/repositories/product.repository';
import { ConflictError } from '../../../shared/application/errors/application.errors';

/**
 * Elimina una tienda.
 *
 * - Termina sin error si la tienda no existe (idempotencia): no consulta
 *   productos ni ejecuta borrados.
 * - Lanza `ConflictError` si tiene al menos un producto asociado: el
 *   borrado con dependencias sería destructivo e inesperado.
 * - Ejecuta `delete` únicamente cuando la tienda existe y no está en uso.
 *   Los errores de los puertos se propagan sin envolver.
 */
/** Dependencias de `DeleteStoreUseCase`. */
export interface DeleteStoreUseCaseDependencies {
  readonly storeRepository: StoreRepository;
  readonly productRepository: ProductRepository;
}

export class DeleteStoreUseCase {
  private readonly storeRepository: StoreRepository;
  private readonly productRepository: ProductRepository;

  constructor({
    storeRepository,
    productRepository,
  }: DeleteStoreUseCaseDependencies) {
    this.storeRepository = storeRepository;
    this.productRepository = productRepository;
  }

  async execute(id: string): Promise<void> {
    const existing = await this.storeRepository.findById(id);
    if (existing === null) {
      return;
    }

    const products = await this.productRepository.findByStoreId(id);
    if (products.length > 0) {
      throw new ConflictError(
        `La tienda '${existing.name}' (id '${id}') tiene ${products.length} producto(s) asociado(s) y no puede eliminarse.`,
      );
    }

    await this.storeRepository.delete(id);
  }
}
