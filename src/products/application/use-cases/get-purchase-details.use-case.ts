import type { Product } from '../../domain/entities/product.entity';
import type { Category } from '../../../categories/domain/entities/category.entity';
import type { Store } from '../../../stores/domain/entities/store.entity';
import type { Warranty } from '../../../warranties/domain/entities/warranty.entity';
import type { Reminder } from '../../../reminders/domain/entities/reminder.entity';
import type { Attachment } from '../../../attachments/domain/entities/attachment.entity';
import type { ProductRepository } from '../../domain/repositories/product.repository';
import type { CategoryRepository } from '../../../categories/domain/repositories/category.repository';
import type { StoreRepository } from '../../../stores/domain/repositories/store.repository';
import type { WarrantyRepository } from '../../../warranties/domain/repositories/warranty.repository';
import type { ReminderRepository } from '../../../reminders/domain/repositories/reminder.repository';
import type { AttachmentRepository } from '../../../attachments/domain/repositories/attachment.repository';
import type { SettingsRepository } from '../../../settings/domain/repositories/settings.repository';
import type { Clock } from '../../../shared/domain/services/clock';
import type { IsoDate } from '../../../shared/domain/value-objects/iso-date.vo';
import { NotFoundError } from '../../../shared/application/errors/application.errors';

/** Detalle de una compra con todo su contexto (SPEC 11). */
export interface PurchaseDetails {
  readonly product: Product;
  readonly store: Store | null;
  readonly category: Category;
  /** Garantías ordenadas por `startDate` (la cadena de cobertura). */
  readonly warranties: readonly Warranty[];
  /** Recordatorios de todas las garantías, ordenados por offset descendente. */
  readonly reminders: readonly Reminder[];
  /** Adjunto del recibo; `null` cuando no existe. */
  readonly receipt: Attachment | null;
  readonly today: IsoDate;
  readonly expiringThresholdDays: number;
}

/**
 * Devuelve el detalle completo de una compra (SPEC 11).
 *
 * Reglas:
 * - Lanza `NotFoundError` si el producto (o su categoría, a título
 *   defensivo) no existe.
 * - Ordena las garantías por `startDate` (empates por `endDate`).
 * - Reúne los recordatorios de todas las garantías de la compra y los
 *   ordena por offset descendente (30 antes que 7, como la referencia).
 * - Devuelve `receipt: null` cuando no existe adjunto de recibo; si hay
 *   varios, el primero encontrado.
 * - Incluye `today` y `expiringThresholdDays` para que la presentación
 *   calcule estados derivados sin otra consulta.
 */
/** Dependencias de `GetPurchaseDetailsUseCase`. */
export interface GetPurchaseDetailsUseCaseDependencies {
  readonly productRepository: ProductRepository;
  readonly categoryRepository: CategoryRepository;
  readonly storeRepository: StoreRepository;
  readonly warrantyRepository: WarrantyRepository;
  readonly reminderRepository: ReminderRepository;
  readonly attachmentRepository: AttachmentRepository;
  readonly settingsRepository: SettingsRepository;
  readonly clock: Clock;
}

export class GetPurchaseDetailsUseCase {
  private readonly productRepository: ProductRepository;
  private readonly categoryRepository: CategoryRepository;
  private readonly storeRepository: StoreRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly reminderRepository: ReminderRepository;
  private readonly attachmentRepository: AttachmentRepository;
  private readonly settingsRepository: SettingsRepository;
  private readonly clock: Clock;

  constructor({
    productRepository,
    categoryRepository,
    storeRepository,
    warrantyRepository,
    reminderRepository,
    attachmentRepository,
    settingsRepository,
    clock,
  }: GetPurchaseDetailsUseCaseDependencies) {
    this.productRepository = productRepository;
    this.categoryRepository = categoryRepository;
    this.storeRepository = storeRepository;
    this.warrantyRepository = warrantyRepository;
    this.reminderRepository = reminderRepository;
    this.attachmentRepository = attachmentRepository;
    this.settingsRepository = settingsRepository;
    this.clock = clock;
  }

  async execute(productId: string): Promise<PurchaseDetails> {
    const today = this.clock.today();
    const settings = await this.settingsRepository.get();

    const product = await this.productRepository.findById(productId);
    if (product === null) {
      throw new NotFoundError('Product', productId);
    }

    const category = await this.categoryRepository.findById(product.categoryId);
    if (category === null) {
      throw new NotFoundError('Category', product.categoryId);
    }

    const store =
      product.storeId !== undefined
        ? await this.storeRepository.findById(product.storeId)
        : null;

    const warranties = (await this.warrantyRepository.findByProductId(productId))
      .slice()
      .sort(
        (a, b) =>
          a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate),
      );

    const remindersPerWarranty = await Promise.all(
      warranties.map((warranty) => this.reminderRepository.findByWarrantyId(warranty.id)),
    );
    const reminders = remindersPerWarranty
      .flat()
      .slice()
      .sort((a, b) => b.offsetDays - a.offsetDays || a.fireAt.localeCompare(b.fireAt));

    const receipt =
      (await this.attachmentRepository.findByOwner('product', productId)).find(
        (attachment) => attachment.kind === 'receipt',
      ) ?? null;

    return {
      product,
      store,
      category,
      warranties,
      reminders,
      receipt,
      today,
      expiringThresholdDays: settings.expiringThresholdDays,
    };
  }
}
