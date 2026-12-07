import type {
  Attachment,
  AttachmentOwner,
} from '../../domain/entities/attachment.entity';
import type { AttachmentRepository } from '../../domain/repositories/attachment.repository';

/** Dependencias de `ListAttachmentsByOwnerUseCase`. */
export interface ListAttachmentsByOwnerUseCaseDependencies {
  readonly attachmentRepository: AttachmentRepository;
}

/**
 * Lista los adjuntos del dueño indicado.
 *
 * Devuelve directamente el resultado del repositorio: no comprueba si el
 * dueño existe (un identificador sin coincidencias produce el array vacío
 * que devuelve el puerto) ni añade ordenamiento, filtros ni paginación.
 */
export class ListAttachmentsByOwnerUseCase {
  private readonly attachmentRepository: AttachmentRepository;

  constructor({
    attachmentRepository,
  }: ListAttachmentsByOwnerUseCaseDependencies) {
    this.attachmentRepository = attachmentRepository;
  }

  async execute(
    ownerType: AttachmentOwner,
    ownerId: string,
  ): Promise<readonly Attachment[]> {
    return this.attachmentRepository.findByOwner(ownerType, ownerId);
  }
}
