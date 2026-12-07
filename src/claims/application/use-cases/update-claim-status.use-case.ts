import {
  updateClaimStatus,
  type Claim,
  type ClaimStatusUpdate,
} from '../../domain/entities/claim.entity';
import type { ClaimRepository } from '../../domain/repositories/claim.repository';
import type { Clock } from '../../../shared/domain/services/clock';
import { NotFoundError } from '../../../shared/application/errors/application.errors';

/**
 * Identificador y transición de estado de una reclamación. El llamador no
 * fija `updatedAt`: lo asigna el caso de uso con `Clock`.
 */
export interface UpdateClaimStatusInput {
  readonly id: string;
  readonly changes: Omit<ClaimStatusUpdate, 'updatedAt'>;
}

/**
 * Transiciona el estado de una reclamación.
 *
 * - Lanza `NotFoundError` si la reclamación no existe; en ese caso no se
 *   ejecuta `save`.
 * - Aplica `updateClaimStatus` con `updatedAt` obtenido de `Clock`.
 * - Exige `resolvedAt` en la entrada cuando el estado destino es
 *   `'resolved'` o `'rejected'`: la fecha de resolución es un dato del
 *   negocio y este caso de uso no la genera. Sus
 *   `DomainValidationError` se propagan sin envolver.
 * - Al pasar a `'open'` o `'in_progress'`, el dominio limpia `resolvedAt`
 *   y `resolution` (invariante "resuelto ⟺ tiene fecha de resolución").
 * - No restringe transiciones: permite reabrir una reclamación resuelta o
 *   rechazada.
 * - Devuelve la entidad actualizada (el repositorio persiste con
 *   `save(entity): Promise<void>`, no se relee).
 */
/** Dependencias de `UpdateClaimStatusUseCase`. */
export interface UpdateClaimStatusUseCaseDependencies {
  readonly claimRepository: ClaimRepository;
  readonly clock: Clock;
}

export class UpdateClaimStatusUseCase {
  private readonly claimRepository: ClaimRepository;
  private readonly clock: Clock;

  constructor({ claimRepository, clock }: UpdateClaimStatusUseCaseDependencies) {
    this.claimRepository = claimRepository;
    this.clock = clock;
  }

  async execute({ id, changes }: UpdateClaimStatusInput): Promise<Claim> {
    const existing = await this.claimRepository.findById(id);
    if (existing === null) {
      throw new NotFoundError('Claim', id);
    }

    const updated = updateClaimStatus(existing, {
      ...changes,
      updatedAt: this.clock.today(),
    });

    await this.claimRepository.save(updated);
    return updated;
  }
}
