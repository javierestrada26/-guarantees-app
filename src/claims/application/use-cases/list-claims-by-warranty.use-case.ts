import type { Claim } from '../../domain/entities/claim.entity';
import type { ClaimRepository } from '../../domain/repositories/claim.repository';

/**
 * Lista las reclamaciones de la garantía indicada.
 *
 * Devuelve directamente el resultado del repositorio: no comprueba si la
 * garantía existe (un identificador sin coincidencias produce el array
 * vacío que devuelve el puerto) ni añade ordenamiento, filtros ni
 * paginación.
 */
export class ListClaimsByWarrantyUseCase {
  private readonly claimRepository: ClaimRepository;

  constructor(claimRepository: ClaimRepository) {
    this.claimRepository = claimRepository;
  }

  async execute(warrantyId: string): Promise<readonly Claim[]> {
    return this.claimRepository.findByWarrantyId(warrantyId);
  }
}
