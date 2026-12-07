import {
  createAttachment,
  type Attachment,
} from '../../domain/entities/attachment.entity';
import type { AttachmentRepository } from '../../domain/repositories/attachment.repository';
import type { ProductRepository } from '../../../products/domain/repositories/product.repository';
import type { WarrantyRepository } from '../../../warranties/domain/repositories/warranty.repository';
import type { ClaimRepository } from '../../../claims/domain/repositories/claim.repository';
import { NotFoundError } from '../../../shared/application/errors/application.errors';

/**
 * Identificador y cambios parciales de un adjunto. `id` y `createdAt` no
 * son modificables: se conservan de la entidad existente.
 */
export interface UpdateAttachmentInput {
  readonly id: string;
  readonly changes: Partial<Omit<Attachment, 'id' | 'createdAt'>>;
}

/**
 * Actualiza un adjunto.
 *
 * - Lanza `NotFoundError` si el adjunto no existe.
 * - Combina los cambios con la entidad existente con semántica de campos
 *   opcionales: un campo omitido o con valor `undefined` conserva su
 *   valor actual. Conserva `id` y `createdAt`.
 * - Revalida la entidad completa con `createAttachment`; sus
 *   `DomainValidationError` se propagan sin envolver, antes de consultar
 *   el dueño, y en ese caso no se ejecuta `save`.
 * - Valida siempre la existencia del dueño resultante, aunque sus
 *   identificadores no hayan cambiado: `product` mediante
 *   `ProductRepository`, `warranty` mediante `WarrantyRepository` y
 *   `claim` mediante `ClaimRepository`. Un dueño ausente lanza
 *   `NotFoundError` con la entidad correspondiente y no ejecuta `save`.
 * - Permite actualizar todos los campos excepto `id` y `createdAt`,
 *   incluido el dueño.
 * - Devuelve la entidad actualizada (el repositorio persiste con
 *   `save(entity): Promise<void>`, no se relee).
 */
/** Dependencias de `UpdateAttachmentUseCase`. */
export interface UpdateAttachmentUseCaseDependencies {
  readonly attachmentRepository: AttachmentRepository;
  readonly productRepository: ProductRepository;
  readonly warrantyRepository: WarrantyRepository;
  readonly claimRepository: ClaimRepository;
}

export class UpdateAttachmentUseCase {
  private readonly attachmentRepository: AttachmentRepository;
  private readonly productRepository: ProductRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly claimRepository: ClaimRepository;

  constructor({
    attachmentRepository,
    productRepository,
    warrantyRepository,
    claimRepository,
  }: UpdateAttachmentUseCaseDependencies) {
    this.attachmentRepository = attachmentRepository;
    this.productRepository = productRepository;
    this.warrantyRepository = warrantyRepository;
    this.claimRepository = claimRepository;
  }

  async execute({ id, changes }: UpdateAttachmentInput): Promise<Attachment> {
    const existing = await this.attachmentRepository.findById(id);
    if (existing === null) {
      throw new NotFoundError('Attachment', id);
    }

    const updated = createAttachment({
      ownerType: changes.ownerType ?? existing.ownerType,
      ownerId: changes.ownerId ?? existing.ownerId,
      kind: changes.kind ?? existing.kind,
      fileUri: changes.fileUri ?? existing.fileUri,
      fileName: changes.fileName ?? existing.fileName,
      mimeType: changes.mimeType ?? existing.mimeType,
      sizeBytes: changes.sizeBytes ?? existing.sizeBytes,
      id: existing.id,
      createdAt: existing.createdAt,
    });

    switch (updated.ownerType) {
      case 'product': {
        const product = await this.productRepository.findById(
          updated.ownerId,
        );
        if (product === null) {
          throw new NotFoundError('Product', updated.ownerId);
        }
        break;
      }
      case 'warranty': {
        const warranty = await this.warrantyRepository.findById(
          updated.ownerId,
        );
        if (warranty === null) {
          throw new NotFoundError('Warranty', updated.ownerId);
        }
        break;
      }
      case 'claim': {
        const claim = await this.claimRepository.findById(updated.ownerId);
        if (claim === null) {
          throw new NotFoundError('Claim', updated.ownerId);
        }
        break;
      }
    }

    await this.attachmentRepository.save(updated);
    return updated;
  }
}
