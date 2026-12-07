import { createContext, useContext, type ReactNode } from 'react';

// Infraestructura demo (adaptadores en memoria, SPEC 11).
import { DemoDatabase } from '@/shared/infrastructure/demo/demo-database';
import { seedDemoDatabase } from '@/shared/infrastructure/demo/demo-seed';
import { FixedClock } from '@/shared/infrastructure/demo/fixed-clock';
import { SequentialIdGenerator } from '@/shared/infrastructure/demo/sequential-id-generator';
import { InMemoryTransactionManager } from '@/shared/infrastructure/demo/in-memory-transaction-manager';
import { InMemoryCategoryRepository } from '@/categories/infrastructure/repositories/in-memory.category-repository';
import { InMemoryStoreRepository } from '@/stores/infrastructure/repositories/in-memory.store-repository';
import { InMemoryProductRepository } from '@/products/infrastructure/repositories/in-memory.product-repository';
import { InMemoryWarrantyRepository } from '@/warranties/infrastructure/repositories/in-memory.warranty-repository';
import { InMemoryReminderRepository } from '@/reminders/infrastructure/repositories/in-memory.reminder-repository';
import { InMemoryClaimRepository } from '@/claims/infrastructure/repositories/in-memory.claim-repository';
import { InMemoryAttachmentRepository } from '@/attachments/infrastructure/repositories/in-memory.attachment-repository';
import { InMemorySettingsRepository } from '@/settings/infrastructure/repositories/in-memory.settings-repository';

// Casos de uso: los existentes que la app reutiliza y los seis nuevos.
import { ListCategoriesUseCase } from '@/categories/application/use-cases/list-categories.use-case';
import { ListStoresUseCase } from '@/stores/application/use-cases/list-stores.use-case';
import { GetSettingsUseCase } from '@/settings/application/use-cases/get-settings.use-case';
import { UpdateSettingsUseCase } from '@/settings/application/use-cases/update-settings.use-case';
import { CreateAttachmentUseCase } from '@/attachments/application/use-cases/create-attachment.use-case';
import { DeleteProductUseCase } from '@/products/application/use-cases/delete-product.use-case';
import { ListPurchaseItemsUseCase } from '@/products/application/use-cases/list-purchase-items.use-case';
import { GetPurchaseDetailsUseCase } from '@/products/application/use-cases/get-purchase-details.use-case';
import { RegisterPurchaseUseCase } from '@/products/application/use-cases/register-purchase.use-case';
import { GetWarrantyDashboardUseCase } from '@/warranties/application/use-cases/get-warranty-dashboard.use-case';
import { ExtendProductWarrantyUseCase } from '@/warranties/application/use-cases/extend-product-warranty.use-case';
import { SetReminderEnabledUseCase } from '@/reminders/application/use-cases/set-reminder-enabled.use-case';
import { ScheduleWarrantyRemindersUseCase } from '@/reminders/application/use-cases/schedule-warranty-reminders.use-case';
import { CancelReminderUseCase } from '@/reminders/application/use-cases/cancel-reminder.use-case';
import type { Clock } from '@/shared/domain/services/clock';

/**
 * Casos de uso disponibles para los hooks de presentación (SPEC 11).
 *
 * Solo casos de uso: los componentes nunca ven repositorios ni
 * adaptadores de infraestructura.
 */
export interface AppDependencies {
  readonly listCategories: ListCategoriesUseCase;
  readonly listStores: ListStoresUseCase;
  readonly getSettings: GetSettingsUseCase;
  readonly updateSettings: UpdateSettingsUseCase;
  readonly createAttachment: CreateAttachmentUseCase;
  readonly deleteProduct: DeleteProductUseCase;
  readonly listPurchaseItems: ListPurchaseItemsUseCase;
  readonly getPurchaseDetails: GetPurchaseDetailsUseCase;
  readonly registerPurchase: RegisterPurchaseUseCase;
  readonly getWarrantyDashboard: GetWarrantyDashboardUseCase;
  readonly extendProductWarranty: ExtendProductWarrantyUseCase;
  readonly setReminderEnabled: SetReminderEnabledUseCase;
  /** Reloj inyectado (la demo fija 2026-11-19): fuente de «hoy» para etiquetas. */
  readonly clock: Clock;
  /**
   * Restaura los datos de ejemplo (SPEC 11): re-siembra la base demo.
   * Capacidad inyectada desde el borde; los componentes siguen sin ver
   * repositorios ni adaptadores.
   */
  readonly resetDemoData: () => void;
}

/**
 * Composition root de la demo (SPEC 11): construye la base en memoria,
 * la siembra y conecta los casos de uso con sus adaptadores.
 *
 * El seed se ejecuta en cada arranque (SPEC 11: los datos demo se
 * restablecen siempre), así que las mutaciones de una sesión no
 * sobreviven a un reinicio.
 */
export function createDemoDependencies(): AppDependencies {
  const database = new DemoDatabase();
  seedDemoDatabase(database);

  const transactionManager = new InMemoryTransactionManager(database);
  const clock = new FixedClock();
  const idGenerator = new SequentialIdGenerator();

  const categoryRepository = new InMemoryCategoryRepository(database);
  const storeRepository = new InMemoryStoreRepository(database);
  const productRepository = new InMemoryProductRepository(database);
  const warrantyRepository = new InMemoryWarrantyRepository(database);
  const reminderRepository = new InMemoryReminderRepository(database);
  const claimRepository = new InMemoryClaimRepository(database);
  const attachmentRepository = new InMemoryAttachmentRepository(database);
  const settingsRepository = new InMemorySettingsRepository(database);

  const scheduleWarrantyReminders = new ScheduleWarrantyRemindersUseCase({
    warrantyRepository,
    reminderRepository,
    settingsRepository,
    clock,
    idGenerator,
    transactionManager,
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
    deleteProduct: new DeleteProductUseCase({
      productRepository,
      warrantyRepository,
      reminderRepository,
      claimRepository,
      attachmentRepository,
      transactionManager,
    }),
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
      cancelReminder: new CancelReminderUseCase({ reminderRepository }),
      clock,
    }),
    clock,
    resetDemoData: () => {
      seedDemoDatabase(database);
    },
  };
}

const DependenciesContext = createContext<AppDependencies | null>(null);

export function DependenciesProvider({
  value,
  children,
}: {
  readonly value: AppDependencies;
  readonly children: ReactNode;
}) {
  return (
    <DependenciesContext.Provider value={value}>{children}</DependenciesContext.Provider>
  );
}

/** Casos de uso inyectados; solo para hooks de presentación. */
export function useDependencies(): AppDependencies {
  const dependencies = useContext(DependenciesContext);
  if (dependencies === null) {
    throw new Error('useDependencies requiere un <DependenciesProvider> ancestro.');
  }
  return dependencies;
}
