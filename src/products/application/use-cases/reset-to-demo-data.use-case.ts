import { createProduct } from '../../domain/entities/product.entity';
import { createStore, type Store } from '../../../stores/domain/entities/store.entity';
import {
  createWarranty,
  type Warranty,
  type WarrantyType,
} from '../../../warranties/domain/entities/warranty.entity';
import {
  calculateReminderFireAt,
  createReminder,
  type ReminderStatus,
} from '../../../reminders/domain/entities/reminder.entity';
import { createAttachment } from '../../../attachments/domain/entities/attachment.entity';
import type { ProductRepository } from '../../domain/repositories/product.repository';
import type { CategoryRepository } from '../../../categories/domain/repositories/category.repository';
import type { StoreRepository } from '../../../stores/domain/repositories/store.repository';
import type { WarrantyRepository } from '../../../warranties/domain/repositories/warranty.repository';
import type { ReminderRepository } from '../../../reminders/domain/repositories/reminder.repository';
import type { AttachmentRepository } from '../../../attachments/domain/repositories/attachment.repository';
import type { DeleteProductUseCase } from './delete-product.use-case';
import { createMoney } from '../../../shared/domain/value-objects/money.vo';
import type { IsoDate } from '../../../shared/domain/value-objects/iso-date.vo';
import type { Clock } from '../../../shared/domain/services/clock';
import type { IdGenerator } from '../../../shared/domain/services/id-generator';
import type { TransactionManager } from '../../../shared/application/ports/transaction-manager';
import { NotFoundError } from '../../../shared/application/errors/application.errors';

/** Resultado de la restauración: cuántas compras de ejemplo se insertaron. */
export interface ResetToDemoDataResult {
  readonly restoredPurchases: number;
}

/** Extensión de garantía de una compra restaurada (SPEC 11). */
export interface DemoRestoreExtension {
  readonly type: Extract<WarrantyType, 'store' | 'extended'>;
  readonly months: number;
  readonly provider: string;
}

/** Una compra de ejemplo restaurada, sobre las categorías del sistema de V4. */
export interface DemoRestorePurchaseSpec {
  readonly productName: string;
  readonly storeName: string;
  readonly categoryId: string;
  readonly purchaseDate: IsoDate;
  /** Precio en pesos CLP (la entidad lo guarda en centavos). */
  readonly priceClp: number;
  readonly warrantyMonths: number;
  readonly extension?: DemoRestoreExtension;
  readonly hasReceipt: boolean;
}

/** Offsets de los recordatorios restaurados (los del prototipo). */
export const DEMO_RESTORE_REMINDER_OFFSETS: readonly number[] = [30, 7];

/** Tamaño simulado de los recibos restaurados, en bytes. */
export const DEMO_RESTORE_RECEIPT_SIZE_BYTES = 204_800;

/**
 * Las ocho compras del prototipo (SPEC 11), referidas a las categorías del
 * sistema renombradas y añadidas por la migración V4.
 */
export const DEMO_RESTORE_PURCHASES: readonly DemoRestorePurchaseSpec[] = [
  {
    productName: 'Refrigerador Samsung No Frost',
    storeName: 'Falabella',
    categoryId: 'category-system-electrodomesticos',
    purchaseDate: '2024-11-28',
    priceClp: 649990,
    warrantyMonths: 12,
    extension: { type: 'extended', months: 12, provider: 'Falabella Extendida' },
    hasReceipt: true,
  },
  {
    productName: 'MacBook Air M3',
    storeName: 'Apple Store',
    categoryId: 'category-system-electronica',
    purchaseDate: '2025-12-10',
    priceClp: 1299990,
    warrantyMonths: 12,
    hasReceipt: true,
  },
  {
    productName: 'iPhone 16',
    storeName: 'Entel',
    categoryId: 'category-system-electronica',
    purchaseDate: '2026-01-15',
    priceClp: 999990,
    warrantyMonths: 12,
    hasReceipt: true,
  },
  {
    productName: 'Lavadora LG 9 kg',
    storeName: 'Ripley',
    categoryId: 'category-system-electrodomesticos',
    purchaseDate: '2025-03-15',
    priceClp: 459990,
    warrantyMonths: 24,
    hasReceipt: false,
  },
  {
    productName: 'Taladro Bosch GSB 13',
    storeName: 'Sodimac',
    categoryId: 'category-system-vehiculos',
    purchaseDate: '2026-09-01',
    priceClp: 89990,
    warrantyMonths: 24,
    hasReceipt: true,
  },
  {
    productName: 'Bicicleta Trek Marlin 5',
    storeName: 'Trek Store',
    categoryId: 'category-system-deportes',
    purchaseDate: '2026-04-10',
    priceClp: 549990,
    warrantyMonths: 12,
    extension: { type: 'store', months: 12, provider: 'Trek Store' },
    hasReceipt: true,
  },
  {
    productName: 'Audífonos Sony WH-1000XM5',
    storeName: 'Paris',
    categoryId: 'category-system-electronica',
    purchaseDate: '2025-06-03',
    priceClp: 329990,
    warrantyMonths: 12,
    hasReceipt: true,
  },
  {
    productName: 'Sofá modular 3 cuerpos',
    storeName: 'Homy',
    categoryId: 'category-system-hogar',
    purchaseDate: '2026-02-20',
    priceClp: 789990,
    warrantyMonths: 6,
    hasReceipt: false,
  },
];

/**
 * Restaura los datos de ejemplo del prototipo (SPEC 12).
 *
 * Reglas:
 * - Ejecuta TODO dentro de `TransactionManager.runInTransaction`: la base
 *   queda con las ocho compras de ejemplo o exactamente como estaba.
 * - Elimina los agregados de producto existentes con la MISMA cascada que
 *   `DeleteProductUseCase` (se delega en él, dentro de la misma unidad
 *   atómica): adjuntos de producto, garantías y, por garantía, sus
 *   adjuntos, recordatorios y reclamaciones con sus adjuntos.
 * - No elimina categorías ni ajustes, y tampoco las tiendas existentes:
 *   las tiendas demo se REUTILIZAN por nombre normalizado (recortado y en
 *   minúsculas) y solo se crean las que faltan.
 * - Valida que las categorías del sistema referidas existan
 *   (`NotFoundError` en caso contrario) antes de tocar ningún dato.
 * - Inserta las ocho compras con garantía base de fábrica, la extensión
 *   cuando corresponde, recordatorios para los offsets `[30, 7]` colgando
 *   de la última garantía y el recibo simulado cuando corresponde.
 * - Usa `IdGenerator` para todos los ids y una única fecha de
 *   `Clock.today()` para el `createdAt`/`updatedAt` de lo que crea. Las
 *   fechas de compra y de inicio de garantía son las fijas del prototipo.
 * - Recordatorios: un `fireAt` ya pasado respecto a `Clock.today()` se
 *   siembra como `sent` (misma regla del seed de SPEC 11); los futuros
 *   quedan `scheduled`. Siempre se insertan los dos offsets.
 * - Devuelve la cantidad de compras restauradas (8).
 */
/** Dependencias de `ResetToDemoDataUseCase`. */
export interface ResetToDemoDataUseCaseDependencies {
  readonly productRepository: ProductRepository;
  readonly categoryRepository: CategoryRepository;
  readonly storeRepository: StoreRepository;
  readonly warrantyRepository: WarrantyRepository;
  readonly reminderRepository: ReminderRepository;
  readonly attachmentRepository: AttachmentRepository;
  readonly deleteProduct: DeleteProductUseCase;
  readonly transactionManager: TransactionManager;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
}

export class ResetToDemoDataUseCase {
  private readonly productRepository: ProductRepository;
  private readonly categoryRepository: CategoryRepository;
  private readonly storeRepository: StoreRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly reminderRepository: ReminderRepository;
  private readonly attachmentRepository: AttachmentRepository;
  private readonly deleteProduct: DeleteProductUseCase;
  private readonly transactionManager: TransactionManager;
  private readonly clock: Clock;
  private readonly idGenerator: IdGenerator;

  constructor({
    productRepository,
    categoryRepository,
    storeRepository,
    warrantyRepository,
    reminderRepository,
    attachmentRepository,
    deleteProduct,
    transactionManager,
    clock,
    idGenerator,
  }: ResetToDemoDataUseCaseDependencies) {
    this.productRepository = productRepository;
    this.categoryRepository = categoryRepository;
    this.storeRepository = storeRepository;
    this.warrantyRepository = warrantyRepository;
    this.reminderRepository = reminderRepository;
    this.attachmentRepository = attachmentRepository;
    this.deleteProduct = deleteProduct;
    this.transactionManager = transactionManager;
    this.clock = clock;
    this.idGenerator = idGenerator;
  }

  async execute(): Promise<ResetToDemoDataResult> {
    // Una única fecha para todas las filas que crea esta operación.
    const today = this.clock.today();

    return this.transactionManager.runInTransaction(async () => {
      // 1. Falla rápido si el catálogo no tiene las categorías del
      //    sistema de V4: la restauración no puede referenciarlas.
      const categoryIds = [
        ...new Set(DEMO_RESTORE_PURCHASES.map((spec) => spec.categoryId)),
      ];
      for (const categoryId of categoryIds) {
        const category = await this.categoryRepository.findById(categoryId);
        if (category === null) {
          throw new NotFoundError('Category', categoryId);
        }
      }

      // 2. Elimina los agregados existentes con la misma cascada que
      //    DeleteProductUseCase, dentro de esta misma unidad atómica.
      const existingProducts = await this.productRepository.findAll();
      for (const product of existingProducts) {
        await this.deleteProduct.execute(product.id);
      }

      // 3. Tiendas demo: reutiliza por nombre normalizado o crea.
      const stores = await this.storeRepository.findAll();
      const storeByName = new Map(
        stores.map((store) => [normalizeStoreName(store.name), store] as const),
      );

      // 4. Inserta las ocho compras del prototipo.
      let restoredPurchases = 0;
      for (const [index, spec] of DEMO_RESTORE_PURCHASES.entries()) {
        const storeKey = normalizeStoreName(spec.storeName);
        let storeId = storeByName.get(storeKey)?.id;
        if (storeId === undefined) {
          const store: Store = createStore({
            id: this.idGenerator.generate(),
            name: spec.storeName.trim(),
            createdAt: today,
          });
          await this.storeRepository.save(store);
          storeByName.set(storeKey, store);
          storeId = store.id;
        }

        const productId = this.idGenerator.generate();
        await this.productRepository.save(
          createProduct({
            id: productId,
            name: spec.productName,
            categoryId: spec.categoryId,
            storeId,
            purchaseDate: spec.purchaseDate,
            purchasePrice: createMoney(spec.priceClp * 100, 'CLP'),
            createdAt: today,
            updatedAt: today,
          }),
        );

        // Garantía base de fábrica desde la fecha de compra.
        let lastWarranty: Warranty = createWarranty(
          {
            id: this.idGenerator.generate(),
            productId,
            type: 'manufacturer',
            provider: 'Fabricante',
            startDate: spec.purchaseDate,
            durationMonths: spec.warrantyMonths,
            isArchived: false,
            createdAt: today,
            updatedAt: today,
          },
          spec.purchaseDate,
        );
        await this.warrantyRepository.save(lastWarranty);

        // Extensión: empieza donde termina la última garantía existente.
        if (spec.extension !== undefined) {
          lastWarranty = createWarranty(
            {
              id: this.idGenerator.generate(),
              productId,
              type: spec.extension.type,
              provider: spec.extension.provider,
              startDate: lastWarranty.endDate,
              durationMonths: spec.extension.months,
              isArchived: false,
              createdAt: today,
              updatedAt: today,
            },
            spec.purchaseDate,
          );
          await this.warrantyRepository.save(lastWarranty);
        }

        // Recordatorios [30, 7] colgando de la última garantía.
        for (const offsetDays of DEMO_RESTORE_REMINDER_OFFSETS) {
          const fireAt = calculateReminderFireAt(
            lastWarranty.endDate,
            offsetDays,
          );
          const status: ReminderStatus =
            fireAt <= today ? 'sent' : 'scheduled';
          await this.reminderRepository.save(
            createReminder(
              {
                id: this.idGenerator.generate(),
                warrantyId: lastWarranty.id,
                offsetDays,
                status,
                createdAt: today,
              },
              lastWarranty.endDate,
            ),
          );
        }

        // Recibo simulado (los archivos reales llegan en SPEC 13).
        if (spec.hasReceipt) {
          await this.attachmentRepository.save(
            createAttachment({
              id: this.idGenerator.generate(),
              ownerType: 'product',
              ownerId: productId,
              kind: 'receipt',
              fileUri: `demo://receipts/recibo-demo-${index + 1}.jpg`,
              fileName: `recibo-demo-${index + 1}.jpg`,
              mimeType: 'image/jpeg',
              sizeBytes: DEMO_RESTORE_RECEIPT_SIZE_BYTES,
              createdAt: today,
            }),
          );
        }

        restoredPurchases += 1;
      }

      return { restoredPurchases };
    });
  }
}

/** Clave de reutilización de tiendas: nombre recortado en minúsculas. */
function normalizeStoreName(name: string): string {
  return name.trim().toLowerCase();
}
