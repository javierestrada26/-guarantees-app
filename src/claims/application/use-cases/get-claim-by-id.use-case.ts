import type { Claim } from '../../domain/entities/claim.entity';
import type { ClaimRepository } from '../../domain/repositories/claim.repository';

/** Dependencias de `GetClaimByIdUseCase`. */
export interface GetClaimByIdUseCaseDependencies {
  readonly claimRepository: ClaimRepository;
}

/**
 * Consulta la reclamación con el identificador indicado.
 *
 * La ausencia es un estado normal de una consulta: se representa con
 * `null`, no con `NotFoundError` (ese error es de los comandos, que no
 * pueden continuar sin su entidad). Devuelve directamente el resultado del
 * repositorio, sin validaciones adicionales.
 */
export class GetClaimByIdUseCase {
  private readonly claimRepository: ClaimRepository;

  constructor({ claimRepository }: GetClaimByIdUseCaseDependencies) {
    this.claimRepository = claimRepository;
  }

  async execute(id: string): Promise<Claim | null> {
    return this.claimRepository.findById(id);
  }
}
