import type { Claim } from '../../domain/entities/claim.entity';
import type { ClaimRepository } from '../../domain/repositories/claim.repository';

/** Dependencias de `ListClaimsUseCase`. */
export interface ListClaimsUseCaseDependencies {
  readonly claimRepository: ClaimRepository;
}

/**
 * Lista todas las reclamaciones.
 *
 * Devuelve el resultado del repositorio tal cual: no añade ordenamiento,
 * filtros ni paginación (fuera del alcance de esta spec).
 */
export class ListClaimsUseCase {
  private readonly claimRepository: ClaimRepository;

  constructor({ claimRepository }: ListClaimsUseCaseDependencies) {
    this.claimRepository = claimRepository;
  }

  async execute(): Promise<readonly Claim[]> {
    return this.claimRepository.findAll();
  }
}
