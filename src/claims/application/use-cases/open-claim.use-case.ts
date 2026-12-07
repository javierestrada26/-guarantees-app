import { openClaim, type Claim } from '../../domain/entities/claim.entity';
import type { ClaimRepository } from '../../domain/repositories/claim.repository';
import type { Warranty } from '../../../warranties/domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../../warranties/domain/repositories/warranty.repository';
import type { SettingsRepository } from '../../../settings/domain/repositories/settings.repository';
import type { Clock } from '../../../shared/domain/services/clock';
import type { IdGenerator } from '../../../shared/domain/services/id-generator';
import { NotFoundError } from '../../../shared/application/errors/application.errors';

/**
 * Datos de una reclamación nueva. El llamador no controla `id`, `status`
 * (siempre nace `'open'`), `openedAt`, `resolvedAt`, `resolution` ni
 * `updatedAt`: los fija el caso de uso con sus puertos y el dominio.
 */
export type OpenClaimInput = Omit<
  Claim,
  'id' | 'status' | 'openedAt' | 'resolvedAt' | 'resolution' | 'updatedAt'
>;

/**
 * Abre una reclamación sobre una garantía.
 *
 * - Comprueba que la garantía existe mediante `WarrantyRepository` y lanza
 *   `NotFoundError` si no: sin garantía no hay nada que reclamar, y no se
 *   consulta configuración ni se genera identidad.
 * - Lee `Settings.expiringThresholdDays` mediante `SettingsRepository`:
 *   `openClaim` lo necesita para evaluar el estado de la garantía.
 * - Genera `id` con `IdGenerator`; `openedAt` y `updatedAt` proceden de la
 *   misma llamada a `Clock.today()`.
 * - Construye y valida la entidad con `openClaim`: si la garantía está
 *   expirada en la fecha de apertura, su `DomainValidationError` se
 *   propaga sin envolver y no se ejecuta `save`.
 * - La reclamación nace con `status: 'open'`, sin `resolvedAt` ni
 *   `resolution`.
 * - Devuelve la entidad construida (el repositorio persiste con
 *   `save(entity): Promise<void>`, no se relee).
 */
/** Dependencias de `OpenClaimUseCase`. */
export interface OpenClaimUseCaseDependencies {
  readonly claimRepository: ClaimRepository;
  readonly warrantyRepository: WarrantyRepository;
  readonly settingsRepository: SettingsRepository;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
}

export class OpenClaimUseCase {
  private readonly claimRepository: ClaimRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly settingsRepository: SettingsRepository;
  private readonly clock: Clock;
  private readonly idGenerator: IdGenerator;

  constructor({
    claimRepository,
    warrantyRepository,
    settingsRepository,
    clock,
    idGenerator,
  }: OpenClaimUseCaseDependencies) {
    this.claimRepository = claimRepository;
    this.warrantyRepository = warrantyRepository;
    this.settingsRepository = settingsRepository;
    this.clock = clock;
    this.idGenerator = idGenerator;
  }

  async execute(input: OpenClaimInput): Promise<Claim> {
    const warranty = await this.warrantyRepository.findById(input.warrantyId);
    if (warranty === null) {
      throw new NotFoundError('Warranty', input.warrantyId);
    }

    const settings = await this.settingsRepository.get();

    const id = this.idGenerator.generate();
    const today = this.clock.today();
    const claim = openClaim(
      {
        ...input,
        id,
        openedAt: today,
        updatedAt: today,
      },
      warranty,
      settings.expiringThresholdDays,
    );

    await this.claimRepository.save(claim);
    return claim;
  }
}
