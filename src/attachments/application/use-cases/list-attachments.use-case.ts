import type { Attachment } from '../../domain/entities/attachment.entity';
import type { AttachmentRepository } from '../../domain/repositories/attachment.repository';

/** Dependencias de `ListAttachmentsUseCase`. */
export interface ListAttachmentsUseCaseDependencies {
  readonly attachmentRepository: AttachmentRepository;
}

/**
 * Lista todos los adjuntos.
 *
 * Devuelve el resultado del repositorio tal cual: no añade ordenamiento,
 * filtros ni paginación (fuera del alcance de esta spec).
 */
export class ListAttachmentsUseCase {
  private readonly attachmentRepository: AttachmentRepository;

  constructor({ attachmentRepository }: ListAttachmentsUseCaseDependencies) {
    this.attachmentRepository = attachmentRepository;
  }

  async execute(): Promise<readonly Attachment[]> {
    return this.attachmentRepository.findAll();
  }
}
