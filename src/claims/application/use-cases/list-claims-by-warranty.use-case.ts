import type { Claim } from '../../domain/entities/claim.entity';
import type { ClaimRepository } from '../../domain/repositories/claim.repository';

/** Dependencias de `ListClaimsByWarrantyUseCase`. */
export interface ListClaimsByWarrantyUseCaseDependencies {
  readonly claimRepository: ClaimRepository;
}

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

  constructor({
    claimRepository,
  }: ListClaimsByWarrantyUseCaseDependencies) {
    this.claimRepository = claimRepository;
  }

  async execute(warrantyId: string): Promise<readonly Claim[]> {
    return this.claimRepository.findByWarrantyId(warrantyId);
  }
}
