import type { Warranty } from '../../domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../domain/repositories/warranty.repository';

/** Dependencias de `ListWarrantiesUseCase`. */
export interface ListWarrantiesUseCaseDependencies {
  readonly warrantyRepository: WarrantyRepository;
}

/**
 * Lista todas las garantías.
 *
 * Devuelve el resultado del repositorio tal cual: no añade ordenamiento,
 * filtros ni paginación (fuera del alcance de esta spec).
 */
export class ListWarrantiesUseCase {
  private readonly warrantyRepository: WarrantyRepository;

  constructor({ warrantyRepository }: ListWarrantiesUseCaseDependencies) {
    this.warrantyRepository = warrantyRepository;
  }

  async execute(): Promise<readonly Warranty[]> {
    return this.warrantyRepository.findAll();
  }
}
