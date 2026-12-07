import type { ClaimRepository } from '../../domain/repositories/claim.repository';
import type { AttachmentRepository } from '../../../attachments/domain/repositories/attachment.repository';
import type { TransactionManager } from '../../../shared/application/ports/transaction-manager';

/**
 * Elimina una reclamación con sus adjuntos.
 *
 * La comprobación de existencia y toda la cascada se ejecutan dentro de
 * una única llamada a `TransactionManager.runInTransaction`: la operación
 * es atómica y un fallo intermedio no deja el agregado parcialmente
 * eliminado (el rollback lo decide el adaptador del puerto).
 *
 * Orden de operaciones:
 * 1. Buscar la reclamación; si no existe, terminar sin más consultas ni
 *    borrados.
 * 2. Obtener y eliminar los adjuntos con dueño `('claim', claimId)`.
 * 3. Eliminar la reclamación al final.
 *
 * Restricciones:
 * - Utiliza únicamente los métodos ya existentes de los contratos:
 *   consulta por dueño y `delete` individual; sin `deleteBy*` ni
 *   borrados masivos.
 * - Un error interrumpe la operación y llega al llamador sin fallback.
 * - La cascada elimina metadatos persistidos; los archivos físicos
 *   quedan fuera de alcance (specs futuras).
 */
/** Dependencias de `DeleteClaimUseCase`. */
export interface DeleteClaimUseCaseDependencies {
  readonly claimRepository: ClaimRepository;
  readonly attachmentRepository: AttachmentRepository;
  readonly transactionManager: TransactionManager;
}

export class DeleteClaimUseCase {
  private readonly claimRepository: ClaimRepository;
  private readonly attachmentRepository: AttachmentRepository;
  private readonly transactionManager: TransactionManager;

  constructor({
    claimRepository,
    attachmentRepository,
    transactionManager,
  }: DeleteClaimUseCaseDependencies) {
    this.claimRepository = claimRepository;
    this.attachmentRepository = attachmentRepository;
    this.transactionManager = transactionManager;
  }

  async execute(id: string): Promise<void> {
    await this.transactionManager.runInTransaction(async () => {
      const claim = await this.claimRepository.findById(id);
      if (claim === null) {
        return;
      }

      // Adjuntos de la reclamación, antes que la propia reclamación.
      const attachments = await this.attachmentRepository.findByOwner(
        'claim',
        id,
      );
      for (const attachment of attachments) {
        await this.attachmentRepository.delete(attachment.id);
      }

      // La reclamación se elimina al final, sin dependencias pendientes.
      await this.claimRepository.delete(id);
    });
  }
}
