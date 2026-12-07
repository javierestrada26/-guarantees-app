import type { Warranty } from '../../domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../domain/repositories/warranty.repository';

/**
 * Consulta la garantía con el identificador indicado.
 *
 * La ausencia es un estado normal de una consulta: se representa con
 * `null`, no con `NotFoundError` (ese error es de los comandos, que no
 * pueden continuar sin su entidad). Devuelve directamente el resultado del
 * repositorio, sin validaciones adicionales.
 */
export class GetWarrantyByIdUseCase {
  private readonly warrantyRepository: WarrantyRepository;

  constructor(warrantyRepository: WarrantyRepository) {
    this.warrantyRepository = warrantyRepository;
  }

  async execute(id: string): Promise<Warranty | null> {
    return this.warrantyRepository.findById(id);
  }
}
