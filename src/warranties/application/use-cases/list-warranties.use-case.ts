import type { Warranty } from '../../domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../domain/repositories/warranty.repository';

/**
 * Lista todas las garantías.
 *
 * Devuelve el resultado del repositorio tal cual: no añade ordenamiento,
 * filtros ni paginación (fuera del alcance de esta spec).
 */
export class ListWarrantiesUseCase {
  private readonly warrantyRepository: WarrantyRepository;

  constructor(warrantyRepository: WarrantyRepository) {
    this.warrantyRepository = warrantyRepository;
  }

  async execute(): Promise<readonly Warranty[]> {
    return this.warrantyRepository.findAll();
  }
}
