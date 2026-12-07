import type { Attachment } from '../../domain/entities/attachment.entity';
import type { AttachmentRepository } from '../../domain/repositories/attachment.repository';

/** Dependencias de `GetAttachmentByIdUseCase`. */
export interface GetAttachmentByIdUseCaseDependencies {
  readonly attachmentRepository: AttachmentRepository;
}

/**
 * Consulta el adjunto con el identificador indicado.
 *
 * La ausencia es un estado normal de una consulta: se representa con
 * `null`, no con `NotFoundError` (ese error es de los comandos, que no
 * pueden continuar sin su entidad). Devuelve directamente el resultado del
 * repositorio, sin validaciones adicionales.
 */
export class GetAttachmentByIdUseCase {
  private readonly attachmentRepository: AttachmentRepository;

  constructor({ attachmentRepository }: GetAttachmentByIdUseCaseDependencies) {
    this.attachmentRepository = attachmentRepository;
  }

  async execute(id: string): Promise<Attachment | null> {
    return this.attachmentRepository.findById(id);
  }
}
