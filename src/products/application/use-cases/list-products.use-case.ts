import type { Product } from '../../domain/entities/product.entity';
import type { ProductRepository } from '../../domain/repositories/product.repository';

/** Dependencias de `ListProductsUseCase`. */
export interface ListProductsUseCaseDependencies {
  readonly productRepository: ProductRepository;
}

/**
 * Lista todos los productos.
 *
 * Devuelve el resultado del repositorio tal cual: no añade ordenamiento,
 * filtros ni paginación (fuera del alcance de esta spec).
 */
export class ListProductsUseCase {
  private readonly productRepository: ProductRepository;

  constructor({ productRepository }: ListProductsUseCaseDependencies) {
    this.productRepository = productRepository;
  }

  async execute(): Promise<readonly Product[]> {
    return this.productRepository.findAll();
  }
}
