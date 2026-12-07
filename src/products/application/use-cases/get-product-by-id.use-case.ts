import type { Product } from '../../domain/entities/product.entity';
import type { ProductRepository } from '../../domain/repositories/product.repository';

/** Dependencias de `GetProductByIdUseCase`. */
export interface GetProductByIdUseCaseDependencies {
  readonly productRepository: ProductRepository;
}

/**
 * Consulta el producto con el identificador indicado.
 *
 * La ausencia es un estado normal de una consulta: se representa con
 * `null`, no con `NotFoundError` (ese error es de los comandos, que no
 * pueden continuar sin su entidad). Devuelve directamente el resultado del
 * repositorio, sin validaciones adicionales.
 */
export class GetProductByIdUseCase {
  private readonly productRepository: ProductRepository;

  constructor({ productRepository }: GetProductByIdUseCaseDependencies) {
    this.productRepository = productRepository;
  }

  async execute(id: string): Promise<Product | null> {
    return this.productRepository.findById(id);
  }
}
