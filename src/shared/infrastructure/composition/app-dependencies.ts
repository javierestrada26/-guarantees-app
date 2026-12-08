import { openDatabase } from '../sqlite/database';
import { SQLiteTransactionManager } from '../sqlite/sqlite-transaction-manager';
import { SystemClock } from '../system-clock';
import { UuidIdGenerator } from '../uuid-id-generator';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { CategoryRepository } from '@/categories/domain/repositories/category.repository';
import type { StoreRepository } from '@/stores/domain/repositories/store.repository';
import type { ProductRepository } from '@/products/domain/repositories/product.repository';
import type { WarrantyRepository } from '@/warranties/domain/repositories/warranty.repository';
import type { ReminderRepository } from '@/reminders/domain/repositories/reminder.repository';
import type { ClaimRepository } from '@/claims/domain/repositories/claim.repository';
import type { AttachmentRepository } from '@/attachments/domain/repositories/attachment.repository';
import type { FileStorage } from '@/attachments/domain/services/file-storage';
import type { ClaimDocumentRenderer } from '@/warranties/application/ports/claim-document-renderer';
import type { SettingsRepository } from '@/settings/domain/repositories/settings.repository';
import { SQLiteCategoryRepository } from '@/categories/infrastructure/repositories/sqlite.category-repository';
import { SQLiteStoreRepository } from '@/stores/infrastructure/repositories/sqlite.store-repository';
import { SQLiteProductRepository } from '@/products/infrastructure/repositories/sqlite.product-repository';
import { SQLiteWarrantyRepository } from '@/warranties/infrastructure/repositories/sqlite.warranty-repository';
import { SQLiteReminderRepository } from '@/reminders/infrastructure/repositories/sqlite.reminder-repository';
import { SQLiteClaimRepository } from '@/claims/infrastructure/repositories/sqlite.claim-repository';
import { SQLiteAttachmentRepository } from '@/attachments/infrastructure/repositories/sqlite.attachment-repository';
import { createFileStorage } from '@/attachments/infrastructure/file-storage/file-storage';
import { createReceiptTextExtractor } from '@/products/infrastructure/ocr/receipt-text-extractor';
import { createBackupFileGateway } from '@/backups/infrastructure/file-storage/backup-file-gateway';
import { CreateBackupUseCase } from '@/backups/application/use-cases/create-backup.use-case';
import { RestoreBackupUseCase } from '@/backups/application/use-cases/restore-backup.use-case';
import { SQLiteSettingsRepository } from '@/settings/infrastructure/repositories/sqlite.settings-repository';
import {
  configureNotifications,
  createNotificationScheduler,
} from '@/reminders/infrastructure/notifications/notification-scheduler';

import { ListCategoriesUseCase } from '@/categories/application/use-cases/list-categories.use-case';
import { ListStoresUseCase } from '@/stores/application/use-cases/list-stores.use-case';
import { GetSettingsUseCase } from '@/settings/application/use-cases/get-settings.use-case';
import { UpdateSettingsUseCase } from '@/settings/application/use-cases/update-settings.use-case';
import { CreateAttachmentUseCase } from '@/attachments/application/use-cases/create-attachment.use-case';
import { ReadReceiptUseCase } from '@/products/application/use-cases/read-receipt.use-case';
import { DeletePurchaseWithFilesUseCase } from '@/products/application/use-cases/delete-purchase-with-files.use-case';
import { DeleteProductUseCase } from '@/products/application/use-cases/delete-product.use-case';
import { ListPurchaseItemsUseCase } from '@/products/application/use-cases/list-purchase-items.use-case';
import { GetPurchaseDetailsUseCase } from '@/products/application/use-cases/get-purchase-details.use-case';
import { RegisterPurchaseUseCase } from '@/products/application/use-cases/register-purchase.use-case';
import { GetWarrantyDashboardUseCase } from '@/warranties/application/use-cases/get-warranty-dashboard.use-case';
import { GenerateClaimDocumentUseCase } from '@/warranties/application/use-cases/generate-claim-document.use-case';
import { createClaimDocumentRenderer } from '@/warranties/infrastructure/documents/claim-document-renderer';
import { ExtendProductWarrantyUseCase } from '@/warranties/application/use-cases/extend-product-warranty.use-case';
import { SetReminderEnabledUseCase } from '@/reminders/application/use-cases/set-reminder-enabled.use-case';
import { ScheduleWarrantyRemindersUseCase } from '@/reminders/application/use-cases/schedule-warranty-reminders.use-case';
import { CancelReminderUseCase } from '@/reminders/application/use-cases/cancel-reminder.use-case';
import { ResetToDemoDataUseCase } from '@/products/application/use-cases/reset-to-demo-data.use-case';
import type { Clock } from '@/shared/domain/services/clock';

/**
 * Aplicación compuesta (SPEC 12): repositorios SQLite, casos de uso
 * conectados y los servicios de infraestructura que los respaldan.
 *
 * El ciclo de vida pertenece al borde de la app: `createAppDependencies()`
 * abre la base UNA sola vez y el provider que la recibe la cierra con
 * `close()` al desmontar. Ningún hook ni componente conoce
 * `SQLiteDatabase`: la conexión no sale de este módulo.
 */
export interface AppDependencies {
  readonly repositories: {
    readonly category: CategoryRepository;
    readonly store: StoreRepository;
    readonly product: ProductRepository;
    readonly warranty: WarrantyRepository;
    readonly reminder: ReminderRepository;
    readonly claim: ClaimRepository;
    readonly attachment: AttachmentRepository;
    readonly settings: SettingsRepository;
  };
  readonly useCases: {
    readonly listCategories: ListCategoriesUseCase;
    readonly listStores: ListStoresUseCase;
    readonly getSettings: GetSettingsUseCase;
    readonly updateSettings: UpdateSettingsUseCase;
    readonly createAttachment: CreateAttachmentUseCase;
    readonly readReceipt: ReadReceiptUseCase;
    readonly deleteProduct: DeleteProductUseCase;
    readonly deletePurchaseWithFiles: DeletePurchaseWithFilesUseCase;
    readonly listPurchaseItems: ListPurchaseItemsUseCase;
    readonly getPurchaseDetails: GetPurchaseDetailsUseCase;
    readonly registerPurchase: RegisterPurchaseUseCase;
    readonly getWarrantyDashboard: GetWarrantyDashboardUseCase;
    readonly generateClaimDocument: GenerateClaimDocumentUseCase;
    readonly extendProductWarranty: ExtendProductWarrantyUseCase;
    readonly setReminderEnabled: SetReminderEnabledUseCase;
    readonly resetToDemoData: ResetToDemoDataUseCase;
    readonly createBackup: CreateBackupUseCase;
    readonly restoreBackup: RestoreBackupUseCase;
  };
  /** Reloj real: «hoy» es la fecha del dispositivo. */
  readonly clock: Clock;
  /**
   * Almacenamiento persistente de archivos (SPEC 13): documentos de la
   * app en Android e iOS, IndexedDB en web. Ningún caso de uso conoce
   * el adaptador concreto; se inyecta aquí.
   */
  readonly fileStorage: FileStorage;
  /**
   * Puerto de entrega del documento de reclamación (SPEC 13): compartir
   * PDF en nativo, impresión del navegador en web.
   */
  readonly claimDocumentRenderer: ClaimDocumentRenderer;
  /** Cierra la única conexión a la base; lo llama el provider al desmontar. */
  readonly close: () => Promise<void>;
}

/**
 * Composition root real (SPEC 12, extendido en SPEC 13).
 *
 * Abre la base con `openDatabase()` (una sola conexión, con las
 * migraciones aplicadas), instancia los ocho repositorios SQLite y los
 * casos de uso de la app sobre los servicios reales: `SystemClock`,
 * `UuidIdGenerator` y `SQLiteTransactionManager`.
 *
 * Desde SPEC 13 inyecta además `FileStorage` —documentos de la app en
 * nativo, IndexedDB en web— resuelto por plataforma al importar el
 * adaptador (`file-storage.ts` / `file-storage.web.ts`), y el
 * `NotificationScheduler` con su handler de primer plano —`expo-notifications`
 * en nativo, degradación explícita en web (`notification-scheduler.ts` /
 * `notification-scheduler.web.ts`).
 *
 * Los errores de apertura y migración se propagan sin fallback: una app
 * sin base no tiene estado usable y el borde decide cómo mostrarlo.
 */
export async function createAppDependencies(): Promise<AppDependencies> {
  const db: SQLiteDatabase = await openDatabase();

  const transactionManager = new SQLiteTransactionManager(db);
  const clock = new SystemClock();
  const idGenerator = new UuidIdGenerator();
  const fileStorage = createFileStorage(idGenerator);

  const categoryRepository = new SQLiteCategoryRepository(db);
  const storeRepository = new SQLiteStoreRepository(db);
  const productRepository = new SQLiteProductRepository(db);
  const warrantyRepository = new SQLiteWarrantyRepository(db);
  const reminderRepository = new SQLiteReminderRepository(db);
  const claimRepository = new SQLiteClaimRepository(db);
  const attachmentRepository = new SQLiteAttachmentRepository(db);
  const settingsRepository = new SQLiteSettingsRepository(db);

  // Notificaciones locales (SPEC 13): adaptador por plataforma y handler
  // en primer plano configurado una sola vez al componer la app.
  const notificationScheduler = createNotificationScheduler();
  configureNotifications();

  // Entrega del documento de reclamación (SPEC 13): compartir PDF en
  // nativo, impresión del navegador en web.
  const claimDocumentRenderer = createClaimDocumentRenderer();

  // Archivo de respaldo (SPEC 13): share/descarga en nativo, selector
  // de archivos del navegador en web.
  const backupFileGateway = createBackupFileGateway();

  const scheduleWarrantyReminders = new ScheduleWarrantyRemindersUseCase({
    warrantyRepository,
    reminderRepository,
    productRepository,
    storeRepository,
    settingsRepository,
    notificationScheduler,
    clock,
    idGenerator,
    transactionManager,
  });

  const cancelReminder = new CancelReminderUseCase({
    reminderRepository,
    notificationScheduler,
  });

  const deleteProduct = new DeleteProductUseCase({
    productRepository,
    warrantyRepository,
    reminderRepository,
    claimRepository,
    attachmentRepository,
    transactionManager,
  });

  const deletePurchaseWithFiles = new DeletePurchaseWithFilesUseCase({
    productRepository,
    warrantyRepository,
    claimRepository,
    attachmentRepository,
    fileStorage,
    deleteProduct,
  });

  const listPurchaseItems = new ListPurchaseItemsUseCase({
    productRepository,
    categoryRepository,
    storeRepository,
    warrantyRepository,
    settingsRepository,
    clock,
  });

  return {
    repositories: {
      category: categoryRepository,
      store: storeRepository,
      product: productRepository,
      warranty: warrantyRepository,
      reminder: reminderRepository,
      claim: claimRepository,
      attachment: attachmentRepository,
      settings: settingsRepository,
    },
    useCases: {
      listCategories: new ListCategoriesUseCase({ categoryRepository }),
      listStores: new ListStoresUseCase({ storeRepository }),
      getSettings: new GetSettingsUseCase({ settingsRepository }),
      updateSettings: new UpdateSettingsUseCase({ settingsRepository }),
      createAttachment: new CreateAttachmentUseCase({
        attachmentRepository,
        productRepository,
        warrantyRepository,
        claimRepository,
        clock,
        idGenerator,
      }),
      readReceipt: new ReadReceiptUseCase({
        receiptTextExtractor: createReceiptTextExtractor(),
        settingsRepository,
      }),
      deleteProduct,
      deletePurchaseWithFiles,
      listPurchaseItems,
      getPurchaseDetails: new GetPurchaseDetailsUseCase({
        productRepository,
        categoryRepository,
        storeRepository,
        warrantyRepository,
        reminderRepository,
        attachmentRepository,
        settingsRepository,
        clock,
      }),
      registerPurchase: new RegisterPurchaseUseCase({
        productRepository,
        categoryRepository,
        storeRepository,
        warrantyRepository,
        attachmentRepository,
        scheduleWarrantyReminders,
        clock,
        idGenerator,
        transactionManager,
      }),
      getWarrantyDashboard: new GetWarrantyDashboardUseCase({
        listPurchaseItems,
        reminderRepository,
        settingsRepository,
        clock,
      }),
      generateClaimDocument: new GenerateClaimDocumentUseCase({
        productRepository,
        storeRepository,
        warrantyRepository,
        attachmentRepository,
        settingsRepository,
        clock,
      }),
      extendProductWarranty: new ExtendProductWarrantyUseCase({
        productRepository,
        warrantyRepository,
        storeRepository,
        clock,
        idGenerator,
        transactionManager,
      }),
      setReminderEnabled: new SetReminderEnabledUseCase({
        reminderRepository,
        warrantyRepository,
        productRepository,
        storeRepository,
        notificationScheduler,
        cancelReminder,
        clock,
      }),
      resetToDemoData: new ResetToDemoDataUseCase({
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
      }),
      createBackup: new CreateBackupUseCase({
        categoryRepository,
        storeRepository,
        productRepository,
        warrantyRepository,
        reminderRepository,
        claimRepository,
        attachmentRepository,
        settingsRepository,
        backupFileGateway,
        clock,
      }),
      restoreBackup: new RestoreBackupUseCase({
        categoryRepository,
        storeRepository,
        productRepository,
        warrantyRepository,
        reminderRepository,
        claimRepository,
        attachmentRepository,
        settingsRepository,
        backupFileGateway,
        transactionManager,
      }),
    },
    clock,
    fileStorage,
    claimDocumentRenderer,
    close: () => db.closeAsync(),
  };
}
