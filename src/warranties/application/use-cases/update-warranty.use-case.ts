import {
  updateWarranty,
  type Warranty,
  type WarrantyChanges,
} from '../../domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../domain/repositories/warranty.repository';
import type { ProductRepository } from '../../../products/domain/repositories/product.repository';
import type { ReminderRepository } from '../../../reminders/domain/repositories/reminder.repository';
import type { Clock } from '../../../shared/domain/services/clock';
import {
  ConflictError,
  NotFoundError,
} from '../../../shared/application/errors/application.errors';

/**
 * Identificador y cambios parciales de una garantía. El llamador no fija
 * `updatedAt`: lo asigna el caso de uso con `Clock`.
 */
export interface UpdateWarrantyInput {
  readonly id: string;
  readonly changes: Omit<WarrantyChanges, 'updatedAt'>;
}

/**
 * Actualiza una garantía.
 *
 * - Lanza `NotFoundError` si la garantía o su producto no existen.
 * - Aplica los cambios con `updateWarranty` (semántica de campos
 *   opcionales sin redefinir), conserva `id`, `productId` y `createdAt`,
 *   y fija `updatedAt` con `Clock`; la revalidación usa la fecha de
 *   compra del producto.
 * - Si `startDate` o `durationMonths` cambian respecto a la garantía
 *   existente, consulta `ReminderRepository.findByWarrantyId` y lanza
 *   `ConflictError` si existe al menos un recordatorio: cambiar `endDate`
 *   invalidaría o desincronizaría sus `fireAt` programados. En ese caso
 *   no se ejecuta `save`.
 * - Un cambio que no afecte a la planificación (por ejemplo, solo
 *   `isArchived`) no consulta ni modifica recordatorios: cancelarlos
 *   sigue siendo una intención independiente.
 * - Los `DomainValidationError` de `updateWarranty` y los errores de los
 *   puertos se propagan sin envolver; en todos los fallos no se ejecuta
 *   `save`.
 * - Devuelve la entidad actualizada (el repositorio persiste con
 *   `save(entity): Promise<void>`, no se relee).
 */
/** Dependencias de `UpdateWarrantyUseCase`. */
export interface UpdateWarrantyUseCaseDependencies {
  readonly warrantyRepository: WarrantyRepository;
  readonly productRepository: ProductRepository;
  readonly reminderRepository: ReminderRepository;
  readonly clock: Clock;
}

export class UpdateWarrantyUseCase {
  private readonly warrantyRepository: WarrantyRepository;
  private readonly productRepository: ProductRepository;
  private readonly reminderRepository: ReminderRepository;
  private readonly clock: Clock;

  constructor({
    warrantyRepository,
    productRepository,
    reminderRepository,
    clock,
  }: UpdateWarrantyUseCaseDependencies) {
    this.warrantyRepository = warrantyRepository;
    this.productRepository = productRepository;
    this.reminderRepository = reminderRepository;
    this.clock = clock;
  }

  async execute({ id, changes }: UpdateWarrantyInput): Promise<Warranty> {
    const existing = await this.warrantyRepository.findById(id);
    if (existing === null) {
      throw new NotFoundError('Warranty', id);
    }

    const product = await this.productRepository.findById(existing.productId);
    if (product === null) {
      throw new NotFoundError('Product', existing.productId);
    }

    const updated = updateWarranty(
      existing,
      { ...changes, updatedAt: this.clock.today() },
      product.purchaseDate,
    );

    const changesSchedule =
      updated.startDate !== existing.startDate ||
      updated.durationMonths !== existing.durationMonths;
    if (changesSchedule) {
      const reminders = await this.reminderRepository.findByWarrantyId(id);
      if (reminders.length > 0) {
        throw new ConflictError(
          `El cambio de 'startDate' o 'durationMonths' de la garantía '${id}' dejaría desincronizados sus ${reminders.length} recordatorio(s): cancela o elimina primero los recordatorios.`,
        );
      }
    }

    await this.warrantyRepository.save(updated);
    return updated;
  }
}
