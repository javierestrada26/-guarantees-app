import {
  createAttachment,
  type Attachment,
} from '../../domain/entities/attachment.entity';
import type { AttachmentRepository } from '../../domain/repositories/attachment.repository';
import type { ProductRepository } from '../../../products/domain/repositories/product.repository';
import type { WarrantyRepository } from '../../../warranties/domain/repositories/warranty.repository';
import type { ClaimRepository } from '../../../claims/domain/repositories/claim.repository';
import type { Clock } from '../../../shared/domain/services/clock';
import type { IdGenerator } from '../../../shared/domain/services/id-generator';
import { NotFoundError } from '../../../shared/application/errors/application.errors';

/**
 * Datos de un adjunto nuevo. El llamador no controla `id` ni `createdAt`:
 * los fija el caso de uso con sus puertos.
 */
export type CreateAttachmentInput = Omit<Attachment, 'id' | 'createdAt'>;

/**
 * Crea un adjunto.
 *
 * - Genera `id` con `IdGenerator`; `createdAt` procede de una única
 *   llamada a `Clock.today()`.
 * - Construye y valida la entidad con `createAttachment`; sus
 *   `DomainValidationError` se propagan sin envolver, antes de consultar
 *   el dueño, y en ese caso no se ejecuta `save`.
 * - Valida la existencia del dueño usando los valores de la entidad
 *   construida: `product` mediante `ProductRepository`, `warranty` mediante
 *   `WarrantyRepository` y `claim` mediante `ClaimRepository`. Un dueño
 *   ausente lanza `NotFoundError` con la entidad correspondiente y no
 *   ejecuta `save` (evita adjuntos huérfanos sin claves foráneas
 *   polimórficas).
 * - Devuelve la entidad construida (el repositorio persiste con
 *   `save(entity): Promise<void>`, no se relee).
 * - Solo persiste metadatos: no actúa sobre `fileUri` ni sobre ningún
 *   archivo físico (fuera del alcance de esta spec).
 */
/** Dependencias de `CreateAttachmentUseCase`. */
export interface CreateAttachmentUseCaseDependencies {
  readonly attachmentRepository: AttachmentRepository;
  readonly productRepository: ProductRepository;
  readonly warrantyRepository: WarrantyRepository;
  readonly claimRepository: ClaimRepository;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
}

export class CreateAttachmentUseCase {
  private readonly attachmentRepository: AttachmentRepository;
  private readonly productRepository: ProductRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly claimRepository: ClaimRepository;
  private readonly clock: Clock;
  private readonly idGenerator: IdGenerator;

  constructor({
    attachmentRepository,
    productRepository,
    warrantyRepository,
    claimRepository,
    clock,
    idGenerator,
  }: CreateAttachmentUseCaseDependencies) {
    this.attachmentRepository = attachmentRepository;
    this.productRepository = productRepository;
    this.warrantyRepository = warrantyRepository;
    this.claimRepository = claimRepository;
    this.clock = clock;
    this.idGenerator = idGenerator;
  }

  async execute(input: CreateAttachmentInput): Promise<Attachment> {
    const today = this.clock.today();
    const attachment = createAttachment({
      ...input,
      id: this.idGenerator.generate(),
      createdAt: today,
    });

    switch (attachment.ownerType) {
      case 'product': {
        const product = await this.productRepository.findById(
          attachment.ownerId,
        );
        if (product === null) {
          throw new NotFoundError('Product', attachment.ownerId);
        }
        break;
      }
      case 'warranty': {
        const warranty = await this.warrantyRepository.findById(
          attachment.ownerId,
        );
        if (warranty === null) {
          throw new NotFoundError('Warranty', attachment.ownerId);
        }
        break;
      }
      case 'claim': {
        const claim = await this.claimRepository.findById(attachment.ownerId);
        if (claim === null) {
          throw new NotFoundError('Claim', attachment.ownerId);
        }
        break;
      }
    }

    await this.attachmentRepository.save(attachment);
    return attachment;
  }
}
