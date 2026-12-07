import type { Product } from '../../domain/entities/product.entity';
import type { ProductRepository } from '../../domain/repositories/product.repository';

/** Dependencias de `ListProductsByCategoryUseCase`. */
export interface ListProductsByCategoryUseCaseDependencies {
  readonly productRepository: ProductRepository;
}

/**
 * Lista los productos de la categoría indicada.
 *
 * Devuelve directamente el resultado del repositorio: no comprueba si la
 * categoría existe (un identificador sin coincidencias produce el array
 * vacío que devuelve el puerto) ni añade ordenamiento, filtros ni
 * paginación.
 */
export class ListProductsByCategoryUseCase {
  private readonly productRepository: ProductRepository;

  constructor({
    productRepository,
  }: ListProductsByCategoryUseCaseDependencies) {
    this.productRepository = productRepository;
  }

  async execute(categoryId: string): Promise<readonly Product[]> {
    return this.productRepository.findByCategoryId(categoryId);
  }
}
