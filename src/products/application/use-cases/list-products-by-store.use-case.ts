import type { Product } from '../../domain/entities/product.entity';
import type { ProductRepository } from '../../domain/repositories/product.repository';

/** Dependencias de `ListProductsByStoreUseCase`. */
export interface ListProductsByStoreUseCaseDependencies {
  readonly productRepository: ProductRepository;
}

/**
 * Lista los productos de la tienda indicada.
 *
 * Devuelve directamente el resultado del repositorio: no comprueba si la
 * tienda existe (un identificador sin coincidencias produce el array
 * vacío que devuelve el puerto) ni añade ordenamiento, filtros ni
 * paginación.
 */
export class ListProductsByStoreUseCase {
  private readonly productRepository: ProductRepository;

  constructor({ productRepository }: ListProductsByStoreUseCaseDependencies) {
    this.productRepository = productRepository;
  }

  async execute(storeId: string): Promise<readonly Product[]> {
    return this.productRepository.findByStoreId(storeId);
  }
}
