import type { AttachmentRepository } from '../../domain/repositories/attachment.repository';

/**
 * Elimina un adjunto.
 *
 * - Ejecuta directamente `AttachmentRepository.delete(id)`: no realiza
 *   consulta previa de existencia, porque no hay dependencias del
 *   adjunto que exijan una lectura ni una cascada.
 * - Es idempotente: termina sin error cuando el identificador no existe
 *   (garantía del puerto, como en `ReminderRepository.delete`).
 * - Elimina únicamente los metadatos persistidos: no actúa sobre
 *   `fileUri` ni sobre ningún archivo físico (la gestión de archivos
 *   requiere un puerto propio, fuera del alcance de esta spec).
 * - Los errores de los puertos se propagan sin envolver.
 */
/** Dependencias de `DeleteAttachmentUseCase`. */
export interface DeleteAttachmentUseCaseDependencies {
  readonly attachmentRepository: AttachmentRepository;
}

export class DeleteAttachmentUseCase {
  private readonly attachmentRepository: AttachmentRepository;

  constructor({ attachmentRepository }: DeleteAttachmentUseCaseDependencies) {
    this.attachmentRepository = attachmentRepository;
  }

  async execute(id: string): Promise<void> {
    await this.attachmentRepository.delete(id);
  }
}
