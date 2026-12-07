import type { WarrantyRepository } from '../../domain/repositories/warranty.repository';
import type { ReminderRepository } from '../../../reminders/domain/repositories/reminder.repository';
import type { ClaimRepository } from '../../../claims/domain/repositories/claim.repository';
import type { AttachmentRepository } from '../../../attachments/domain/repositories/attachment.repository';
import type { TransactionManager } from '../../../shared/application/ports/transaction-manager';

/**
 * Elimina una garantía con sus dependencias: sus adjuntos, sus
 * recordatorios y sus reclamaciones con los adjuntos de cada una.
 *
 * La comprobación de existencia y toda la cascada se ejecutan dentro de
 * una única llamada a `TransactionManager.runInTransaction`: la operación
 * es atómica y un fallo intermedio no deja el agregado parcialmente
 * eliminado (el rollback lo decide el adaptador del puerto).
 *
 * Orden de operaciones:
 * 1. Buscar la garantía; si no existe, terminar sin más consultas ni
 *    borrados.
 * 2. Obtener y eliminar los adjuntos de la garantía.
 * 3. Obtener y eliminar los recordatorios de la garantía.
 * 4. Obtener las reclamaciones; para cada una, en orden secuencial:
 *    eliminar sus adjuntos y después la reclamación.
 * 5. Eliminar la garantía al final.
 *
 * Restricciones:
 * - Utiliza únicamente los métodos ya existentes de los contratos:
 *   consultas por relación y `delete` individual; sin `deleteBy*` ni
 *   borrados masivos.
 * - Un error interrumpe la operación y llega al llamador sin fallback.
 * - La cascada elimina metadatos persistidos; los archivos físicos y las
 *   notificaciones externas quedan fuera de alcance (specs futuras).
 */
/** Dependencias de `DeleteWarrantyUseCase`. */
export interface DeleteWarrantyUseCaseDependencies {
  readonly warrantyRepository: WarrantyRepository;
  readonly reminderRepository: ReminderRepository;
  readonly claimRepository: ClaimRepository;
  readonly attachmentRepository: AttachmentRepository;
  readonly transactionManager: TransactionManager;
}

export class DeleteWarrantyUseCase {
  private readonly warrantyRepository: WarrantyRepository;
  private readonly reminderRepository: ReminderRepository;
  private readonly claimRepository: ClaimRepository;
  private readonly attachmentRepository: AttachmentRepository;
  private readonly transactionManager: TransactionManager;

  constructor({
    warrantyRepository,
    reminderRepository,
    claimRepository,
    attachmentRepository,
    transactionManager,
  }: DeleteWarrantyUseCaseDependencies) {
    this.warrantyRepository = warrantyRepository;
    this.reminderRepository = reminderRepository;
    this.claimRepository = claimRepository;
    this.attachmentRepository = attachmentRepository;
    this.transactionManager = transactionManager;
  }

  async execute(id: string): Promise<void> {
    await this.transactionManager.runInTransaction(async () => {
      const warranty = await this.warrantyRepository.findById(id);
      if (warranty === null) {
        return;
      }

      // Adjuntos de la garantía.
      const warrantyAttachments = await this.attachmentRepository.findByOwner(
        'warranty',
        id,
      );
      for (const attachment of warrantyAttachments) {
        await this.attachmentRepository.delete(attachment.id);
      }

      // Recordatorios de la garantía.
      const reminders = await this.reminderRepository.findByWarrantyId(id);
      for (const reminder of reminders) {
        await this.reminderRepository.delete(reminder.id);
      }

      // Reclamaciones: sus adjuntos antes que cada reclamación.
      const claims = await this.claimRepository.findByWarrantyId(id);
      for (const claim of claims) {
        const claimAttachments = await this.attachmentRepository.findByOwner(
          'claim',
          claim.id,
        );
        for (const attachment of claimAttachments) {
          await this.attachmentRepository.delete(attachment.id);
        }
        await this.claimRepository.delete(claim.id);
      }

      // La garantía se elimina al final, sin dependencias pendientes.
      await this.warrantyRepository.delete(id);
    });
  }
}
