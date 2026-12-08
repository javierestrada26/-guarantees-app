import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

import {
  createAppDependencies,
  type AppDependencies as ComposedAppDependencies,
} from '@/shared/infrastructure/composition/app-dependencies';
import type { ListCategoriesUseCase } from '@/categories/application/use-cases/list-categories.use-case';
import type { ListStoresUseCase } from '@/stores/application/use-cases/list-stores.use-case';
import type { GetSettingsUseCase } from '@/settings/application/use-cases/get-settings.use-case';
import type { UpdateSettingsUseCase } from '@/settings/application/use-cases/update-settings.use-case';
import type { CreateAttachmentUseCase } from '@/attachments/application/use-cases/create-attachment.use-case';
import type { ReadReceiptUseCase } from '@/products/application/use-cases/read-receipt.use-case';
import type { DeletePurchaseWithFilesUseCase } from '@/products/application/use-cases/delete-purchase-with-files.use-case';
import type { DeleteProductUseCase } from '@/products/application/use-cases/delete-product.use-case';
import type { ListPurchaseItemsUseCase } from '@/products/application/use-cases/list-purchase-items.use-case';
import type { GetPurchaseDetailsUseCase } from '@/products/application/use-cases/get-purchase-details.use-case';
import type { RegisterPurchaseUseCase } from '@/products/application/use-cases/register-purchase.use-case';
import type { GetWarrantyDashboardUseCase } from '@/warranties/application/use-cases/get-warranty-dashboard.use-case';
import type { GenerateClaimDocumentUseCase } from '@/warranties/application/use-cases/generate-claim-document.use-case';
import type { ClaimDocumentRenderer } from '@/warranties/application/ports/claim-document-renderer';
import type { ExtendProductWarrantyUseCase } from '@/warranties/application/use-cases/extend-product-warranty.use-case';
import type { SetReminderEnabledUseCase } from '@/reminders/application/use-cases/set-reminder-enabled.use-case';
import type { ResetToDemoDataUseCase } from '@/products/application/use-cases/reset-to-demo-data.use-case';
import type { CreateBackupUseCase } from '@/backups/application/use-cases/create-backup.use-case';
import type { RestoreBackupUseCase } from '@/backups/application/use-cases/restore-backup.use-case';
import type { Clock } from '@/shared/domain/services/clock';
import type { FileStorage } from '@/attachments/domain/services/file-storage';

/**
 * Casos de uso y servicios de dominio disponibles para los hooks de
 * presentación (SPEC 12, extendido en SPEC 13).
 *
 * Los componentes nunca ven repositorios ni adaptadores de
 * infraestructura: `fileStorage` es el PUERTO de dominio del
 * almacenamiento de archivos (SPEC 13), inyectado por el composition
 * root. La restauración de datos de ejemplo es ahora un caso de uso
 * real sobre SQLite, no una función del seed.
 */
export interface AppDependencies {
  readonly listCategories: ListCategoriesUseCase;
  readonly listStores: ListStoresUseCase;
  readonly getSettings: GetSettingsUseCase;
  readonly updateSettings: UpdateSettingsUseCase;
  readonly createAttachment: CreateAttachmentUseCase;
  readonly readReceipt: ReadReceiptUseCase;
  readonly deleteProduct: DeleteProductUseCase;
  /** Borra la compra con sus archivos físicos (SPEC 13). */
  readonly deletePurchaseWithFiles: DeletePurchaseWithFilesUseCase;
  readonly listPurchaseItems: ListPurchaseItemsUseCase;
  readonly getPurchaseDetails: GetPurchaseDetailsUseCase;
  readonly registerPurchase: RegisterPurchaseUseCase;
  readonly getWarrantyDashboard: GetWarrantyDashboardUseCase;
  readonly generateClaimDocument: GenerateClaimDocumentUseCase;
  readonly extendProductWarranty: ExtendProductWarrantyUseCase;
  readonly setReminderEnabled: SetReminderEnabledUseCase;
  /** Restaura los datos de ejemplo sobre la base real (SPEC 12). */
  readonly resetToDemoData: ResetToDemoDataUseCase;
  /** Exporta un respaldo JSON completo (SPEC 13). */
  readonly createBackup: CreateBackupUseCase;
  /**
   * Restaura un respaldo JSON (SPEC 13): reemplaza TODOS los datos
   * actuales —incluidos los ajustes— tras validar el documento.
   */
  readonly restoreBackup: RestoreBackupUseCase;
  /** Reloj inyectado (SPEC 12: fecha del dispositivo): fuente de «hoy». */
  readonly clock: Clock;
  /** Puerto de almacenamiento de archivos (SPEC 13): guarda los recibos reales. */
  readonly fileStorage: FileStorage;
  /** Puerto de entrega del documento de reclamación (SPEC 13). */
  readonly claimDocumentRenderer: ClaimDocumentRenderer;
}

/** Proyecta la composición de infraestructura a la forma plana de la UI. */
function toPresentationDependencies(
  composed: ComposedAppDependencies,
): AppDependencies {
  return {
    listCategories: composed.useCases.listCategories,
    listStores: composed.useCases.listStores,
    getSettings: composed.useCases.getSettings,
    updateSettings: composed.useCases.updateSettings,
    createAttachment: composed.useCases.createAttachment,
    readReceipt: composed.useCases.readReceipt,
    deleteProduct: composed.useCases.deleteProduct,
    deletePurchaseWithFiles: composed.useCases.deletePurchaseWithFiles,
    listPurchaseItems: composed.useCases.listPurchaseItems,
    getPurchaseDetails: composed.useCases.getPurchaseDetails,
    registerPurchase: composed.useCases.registerPurchase,
    getWarrantyDashboard: composed.useCases.getWarrantyDashboard,
    generateClaimDocument: composed.useCases.generateClaimDocument,
    extendProductWarranty: composed.useCases.extendProductWarranty,
    setReminderEnabled: composed.useCases.setReminderEnabled,
    resetToDemoData: composed.useCases.resetToDemoData,
    createBackup: composed.useCases.createBackup,
    restoreBackup: composed.useCases.restoreBackup,
    clock: composed.clock,
    fileStorage: composed.fileStorage,
    claimDocumentRenderer: composed.claimDocumentRenderer,
  };
}

/** Registra un fallo del borde sin bloquear el flujo (riesgo documentado). */
function logEdgeFailure(context: string, error: unknown): void {
  console.error(`[dependencies] ${context}:`, error);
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

/**
 * Provider asíncrono (SPEC 12): compone la aplicación real en el montaje
 * —abre la base una sola vez— y expone los casos de uso cuando está
 * lista; cierra la conexión al desmontar.
 *
 * - Mientras compone no renderiza nada: el splash sigue visible y el
 *   borde lo sabe a través de `onReady`.
 * - Si el componente se desmonta antes de terminar la composición, la
 *   conexión recién abierta se cierra de inmediato.
 * - Un fallo al cerrar se registra sin bloquear el desmontaje.
 */
export function AppDependenciesProvider({
  onReady,
  children,
}: {
  /** Se invoca una única vez, cuando la composición está lista. */
  readonly onReady: () => void;
  readonly children: ReactNode;
}) {
  const [dependencies, setDependencies] = useState<AppDependencies | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    let closeDatabase: (() => Promise<void>) | undefined;

    void (async () => {
      try {
        const composed = await createAppDependencies();
        if (!active) {
          // Desmontó mientras componía: la conexión no se llega a usar.
          await composed.close().catch((error: unknown) => {
            logEdgeFailure('cierre tras desmontaje prematuro', error);
          });
          return;
        }
        closeDatabase = composed.close;
        setDependencies(toPresentationDependencies(composed));
        onReady();
      } catch (error) {
        // Sin base no hay app utilizable: el error llega al borde y la
        // composición nunca queda «lista» (el splash permanece).
        logEdgeFailure('composición de la aplicación', error);
      }
    })();

    return () => {
      active = false;
      closeDatabase?.().catch((error: unknown) => {
        logEdgeFailure('cierre de la base al desmontar', error);
      });
    };
    // El ciclo de vida se ejecuta una única vez por montaje.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (dependencies === null) {
    return null;
  }

  return (
    <DependenciesContext.Provider value={dependencies}>
      {children}
    </DependenciesContext.Provider>
  );
}

/** Casos de uso inyectados; solo para hooks de presentación. */
export function useDependencies(): AppDependencies {
  const dependencies = useContext(DependenciesContext);
  if (dependencies === null) {
    throw new Error('useDependencies requiere un <AppDependenciesProvider> ancestro.');
  }
  return dependencies;
}
