import { createProduct } from '../../domain/entities/product.entity';
import { createStore, type Store } from '../../../stores/domain/entities/store.entity';
import { createWarranty, type Warranty } from '../../../warranties/domain/entities/warranty.entity';
import {
  createAttachment,
  type Attachment,
} from '../../../attachments/domain/entities/attachment.entity';
import type { ProductRepository } from '../../domain/repositories/product.repository';
import type { CategoryRepository } from '../../../categories/domain/repositories/category.repository';
import type { StoreRepository } from '../../../stores/domain/repositories/store.repository';
import type { WarrantyRepository } from '../../../warranties/domain/repositories/warranty.repository';
import type { AttachmentRepository } from '../../../attachments/domain/repositories/attachment.repository';
import { ScheduleWarrantyRemindersUseCase } from '../../../reminders/application/use-cases/schedule-warranty-reminders.use-case';
import type { Clock } from '../../../shared/domain/services/clock';
import type { IdGenerator } from '../../../shared/domain/services/id-generator';
import type { IsoDate } from '../../../shared/domain/value-objects/iso-date.vo';
import type { Money } from '../../../shared/domain/value-objects/money.vo';
import type { TransactionManager } from '../../../shared/application/ports/transaction-manager';
import { NotFoundError } from '../../../shared/application/errors/application.errors';

/** Metadatos del recibo detectado (o adjuntado) durante el alta. */
export interface ReceiptInput {
  readonly fileName: string;
  readonly fileUri: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
}

/** Datos del alta de una compra completa (SPEC 11). */
export interface RegisterPurchaseInput {
  readonly productName: string;
  readonly storeName: string;
  readonly categoryId: string;
  readonly purchaseDate: IsoDate;
  readonly purchasePrice?: Money;
  readonly warrantyMonths: number;
  readonly receipt?: ReceiptInput;
}

/** Identificadores creados (o reutilizados) por el alta. */
export interface RegisterPurchaseResult {
  readonly productId: string;
  /** Tienda resuelta por nombre (creada solo si no existía). */
  readonly storeId: string;
  readonly warrantyId: string;
  readonly reminderIds: readonly string[];
  /** `null` cuando el alta no incluía recibo. */
  readonly attachmentId: string | null;
}

/**
 * Registra una compra completa: tienda, producto, garantía base,
 * recordatorios y recibo en una única transacción (SPEC 11).
 *
 * Reglas:
 * - Ejecuta TODO dentro de `TransactionManager.runInTransaction`: un fallo
 *   intermedio (validación, escritura o planificación) no deja ninguna fila.
 * - Usa una única fecha de `Clock.today()` para el `createdAt`/`updatedAt`
 *   de la tienda, el producto, la garantía y el recibo que crea.
 * - Normaliza el nombre de tienda y la REUTILIZA si ya existe una con el
 *   mismo nombre sin distinguir mayúsculas; solo crea la tienda si no existe.
 * - Comprueba que la categoría existe (`NotFoundError` en caso contrario).
 * - Crea la garantía base de fábrica (`type: 'manufacturer'`) desde la
 *   fecha de compra; `createWarranty` valida meses y fechas.
 * - Delega los recordatorios en `ScheduleWarrantyRemindersUseCase`: offsets
 *   de `Settings.reminderOffsetsDays`, respetando `notificationsEnabled` y
 *   omitiendo offsets con `fireAt` pasado. La programación de
 *   notificaciones del sistema es mejor esfuerzo dentro de esa delegación
 *   (SPEC 13): un permiso denegado o un fallo dejan el recordatorio
 *   guardado sin `notificationId`.
 * - Crea el adjunto del recibo SOLO cuando `input.receipt` tiene valor.
 * - Devuelve los ids creados (`reminderIds` puede ser vacío).
 * - Los `DomainValidationError` de las factorías se propagan sin envolver.
 */
/** Dependencias de `RegisterPurchaseUseCase`. */
export interface RegisterPurchaseUseCaseDependencies {
  readonly productRepository: ProductRepository;
  readonly categoryRepository: CategoryRepository;
  readonly storeRepository: StoreRepository;
  readonly warrantyRepository: WarrantyRepository;
  readonly attachmentRepository: AttachmentRepository;
  readonly scheduleWarrantyReminders: ScheduleWarrantyRemindersUseCase;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
  readonly transactionManager: TransactionManager;
}

export class RegisterPurchaseUseCase {
  private readonly productRepository: ProductRepository;
  private readonly categoryRepository: CategoryRepository;
  private readonly storeRepository: StoreRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly attachmentRepository: AttachmentRepository;
  private readonly scheduleWarrantyReminders: ScheduleWarrantyRemindersUseCase;
  private readonly clock: Clock;
  private readonly idGenerator: IdGenerator;
  private readonly transactionManager: TransactionManager;

  constructor({
    productRepository,
    categoryRepository,
    storeRepository,
    warrantyRepository,
    attachmentRepository,
    scheduleWarrantyReminders,
    clock,
    idGenerator,
    transactionManager,
  }: RegisterPurchaseUseCaseDependencies) {
    this.productRepository = productRepository;
    this.categoryRepository = categoryRepository;
    this.storeRepository = storeRepository;
    this.warrantyRepository = warrantyRepository;
    this.attachmentRepository = attachmentRepository;
    this.scheduleWarrantyReminders = scheduleWarrantyReminders;
    this.clock = clock;
    this.idGenerator = idGenerator;
    this.transactionManager = transactionManager;
  }

  async execute(input: RegisterPurchaseInput): Promise<RegisterPurchaseResult> {
    // Una única fecha para todas las filas que crea esta operación.
    const today = this.clock.today();

    return this.transactionManager.runInTransaction(async () => {
      const category = await this.categoryRepository.findById(input.categoryId);
      if (category === null) {
        throw new NotFoundError('Category', input.categoryId);
      }

      // Tienda: reutiliza por nombre (sin distinguir mayúsculas) o crea.
      const storeName = input.storeName.trim();
      const stores = await this.storeRepository.findAll();
      const existingStore = stores.find(
        (store) => store.name.toLowerCase() === storeName.toLowerCase(),
      );
      let storeId: string;
      if (existingStore !== undefined) {
        storeId = existingStore.id;
      } else {
        const store: Store = createStore({
          id: this.idGenerator.generate(),
          name: storeName,
          createdAt: today,
        });
        await this.storeRepository.save(store);
        storeId = store.id;
      }

      const product = createProduct({
        id: this.idGenerator.generate(),
        name: input.productName,
        categoryId: input.categoryId,
        storeId,
        purchaseDate: input.purchaseDate,
        ...(input.purchasePrice !== undefined ? { purchasePrice: input.purchasePrice } : {}),
        createdAt: today,
        updatedAt: today,
      });
      await this.productRepository.save(product);

      const warranty: Warranty = createWarranty(
        {
          id: this.idGenerator.generate(),
          productId: product.id,
          type: 'manufacturer',
          provider: 'Fabricante',
          startDate: input.purchaseDate,
          durationMonths: input.warrantyMonths,
          isArchived: false,
          createdAt: today,
          updatedAt: today,
        },
        input.purchaseDate,
      );
      await this.warrantyRepository.save(warranty);

      // Recordatorios de Settings.reminderOffsetsDays (reglas del caso de
      // uso existente: notificationsEnabled, offsets pasados, duplicados).
      // El resultado lleva el estado de cada notificación (SPEC 13); el
      // alta solo expone los ids de los recordatorios.
      const reminders = await this.scheduleWarrantyReminders.execute(warranty.id);

      let attachmentId: string | null = null;
      if (input.receipt !== undefined) {
        const receipt: Attachment = createAttachment({
          id: this.idGenerator.generate(),
          ownerType: 'product',
          ownerId: product.id,
          kind: 'receipt',
          fileName: input.receipt.fileName,
          fileUri: input.receipt.fileUri,
          mimeType: input.receipt.mimeType,
          sizeBytes: input.receipt.sizeBytes,
          createdAt: today,
        });
        await this.attachmentRepository.save(receipt);
        attachmentId = receipt.id;
      }

      return {
        productId: product.id,
        storeId,
        warrantyId: warranty.id,
        reminderIds: reminders.map((result) => result.reminder.id),
        attachmentId,
      };
    });
  }
}
