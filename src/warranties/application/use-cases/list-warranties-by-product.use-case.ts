import type { Warranty } from '../../domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../domain/repositories/warranty.repository';

/** Dependencias de `ListWarrantiesByProductUseCase`. */
export interface ListWarrantiesByProductUseCaseDependencies {
  readonly warrantyRepository: WarrantyRepository;
}

/**
 * Lista las garantías del producto indicado.
 *
 * Devuelve directamente el resultado del repositorio: no comprueba si el
 * producto existe (un identificador sin coincidencias produce el array
 * vacío que devuelve el puerto) ni añade ordenamiento, filtros ni
 * paginación.
 */
export class ListWarrantiesByProductUseCase {
  private readonly warrantyRepository: WarrantyRepository;

  constructor({
    warrantyRepository,
  }: ListWarrantiesByProductUseCaseDependencies) {
    this.warrantyRepository = warrantyRepository;
  }

  async execute(productId: string): Promise<readonly Warranty[]> {
    return this.warrantyRepository.findByProductId(productId);
  }
}
