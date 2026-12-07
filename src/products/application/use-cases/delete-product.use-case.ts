import type { ProductRepository } from '../../domain/repositories/product.repository';
import type { WarrantyRepository } from '../../../warranties/domain/repositories/warranty.repository';
import type { ReminderRepository } from '../../../reminders/domain/repositories/reminder.repository';
import type { ClaimRepository } from '../../../claims/domain/repositories/claim.repository';
import type { AttachmentRepository } from '../../../attachments/domain/repositories/attachment.repository';
import type { TransactionManager } from '../../../shared/application/ports/transaction-manager';

/**
 * Elimina el agregado completo de un producto: sus adjuntos, sus garantías
 * y, para cada garantía, sus adjuntos, recordatorios y reclamaciones con
 * sus propios adjuntos.
 *
 * La comprobación de existencia y toda la cascada se ejecutan dentro de
 * una única llamada a `TransactionManager.runInTransaction`: la operación
 * es atómica y un fallo intermedio no deja el agregado parcialmente
 * eliminado (el rollback lo decide el adaptador del puerto).
 *
 * Orden de operaciones:
 * 1. Buscar el producto; si no existe, terminar sin más consultas ni
 *    borrados.
 * 2. Obtener y eliminar los adjuntos del producto.
 * 3. Obtener las garantías; para cada una, en orden secuencial: eliminar
 *    sus adjuntos, sus recordatorios y sus reclamaciones (con los
 *    adjuntos de cada reclamación antes que la reclamación), y por último
 *    eliminar la garantía. Las operaciones de una garantía terminan antes
 *    de procesar la siguiente.
 * 4. Eliminar el producto al final.
 *
 * Restricciones:
 * - Utiliza únicamente los métodos ya existentes de los contratos:
 *   consultas por relación y `delete` individual; sin `deleteBy*` ni
 *   borrados masivos.
 * - Un error interrumpe la operación y llega al llamador sin fallback.
 * - La cascada elimina metadatos persistidos; los archivos físicos y las
 *   notificaciones externas quedan fuera de alcance (specs futuras).
 */
/** Dependencias de `DeleteProductUseCase`. */
export interface DeleteProductUseCaseDependencies {
  readonly productRepository: ProductRepository;
  readonly warrantyRepository: WarrantyRepository;
  readonly reminderRepository: ReminderRepository;
  readonly claimRepository: ClaimRepository;
  readonly attachmentRepository: AttachmentRepository;
  readonly transactionManager: TransactionManager;
}

export class DeleteProductUseCase {
  private readonly productRepository: ProductRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly reminderRepository: ReminderRepository;
  private readonly claimRepository: ClaimRepository;
  private readonly attachmentRepository: AttachmentRepository;
  private readonly transactionManager: TransactionManager;

  constructor({
    productRepository,
    warrantyRepository,
    reminderRepository,
    claimRepository,
    attachmentRepository,
    transactionManager,
  }: DeleteProductUseCaseDependencies) {
    this.productRepository = productRepository;
    this.warrantyRepository = warrantyRepository;
    this.reminderRepository = reminderRepository;
    this.claimRepository = claimRepository;
    this.attachmentRepository = attachmentRepository;
    this.transactionManager = transactionManager;
  }

  async execute(id: string): Promise<void> {
    await this.transactionManager.runInTransaction(async () => {
      const product = await this.productRepository.findById(id);
      if (product === null) {
        return;
      }

      // Adjuntos del producto.
      const productAttachments = await this.attachmentRepository.findByOwner(
        'product',
        id,
      );
      for (const attachment of productAttachments) {
        await this.attachmentRepository.delete(attachment.id);
      }

      // Agregado de garantías del producto.
      const warranties = await this.warrantyRepository.findByProductId(id);
      for (const warranty of warranties) {
        const warrantyAttachments = await this.attachmentRepository.findByOwner(
          'warranty',
          warranty.id,
        );
        for (const attachment of warrantyAttachments) {
          await this.attachmentRepository.delete(attachment.id);
        }

        const reminders = await this.reminderRepository.findByWarrantyId(
          warranty.id,
        );
        for (const reminder of reminders) {
          await this.reminderRepository.delete(reminder.id);
        }

        const claims = await this.claimRepository.findByWarrantyId(warranty.id);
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

        await this.warrantyRepository.delete(warranty.id);
      }

      // El producto se elimina al final, sin dependencias pendientes.
      await this.productRepository.delete(id);
    });
  }
}
