import { createCategory, type Category } from '@/categories/domain/entities/category.entity';
import { createStore, type Store } from '@/stores/domain/entities/store.entity';
import { createProduct, type Product } from '@/products/domain/entities/product.entity';
import {
  createWarranty,
  type Warranty,
} from '@/warranties/domain/entities/warranty.entity';
import { createReminder, type Reminder } from '@/reminders/domain/entities/reminder.entity';
import {
  openClaim,
  updateClaimStatus,
  type Claim,
} from '@/claims/domain/entities/claim.entity';
import { createAttachment, type Attachment } from '@/attachments/domain/entities/attachment.entity';
import { createSettings, type Settings } from '@/settings/domain/entities/settings.entity';
import type { BackupDocumentV1 } from '../use-cases/create-backup.use-case';

/**
 * Respaldo reconstruido: cada entidad pasó por su factoría canónica y
 * por tanto cumple las invariantes del dominio.
 */
export interface RebuiltBackup {
  readonly categories: readonly Category[];
  readonly stores: readonly Store[];
  readonly products: readonly Product[];
  readonly warranties: readonly Warranty[];
  readonly reminders: readonly Reminder[];
  readonly claims: readonly Claim[];
  readonly attachments: readonly Attachment[];
  readonly settings: Settings;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Reconstruye cada entidad del respaldo con su factoría canónica
 * (SPEC 13).
 *
 * - Valida `version === 1`.
 * - Las factorías validan cada entidad y recalculan los datos derivados
 *   (`endDate`, `fireAt`) desde sus fuentes: el respaldo no persiste
 *   verdades paralelas.
 * - Las reclamaciones se reconstruyen con su ciclo canónico: `openClaim`
 *   valida el nacimiento y `updateClaimStatus` restaura el estado final
 *   con sus reglas (fecha de cierre obligatoria al resolver).
 * - Un registro huérfano (garantía sin producto, aviso sin garantía,
 *   reclamación sin garantía) hace inválido a todo el documento.
 * - Cualquier fallo lanza: el caso de uso lo traduce a
 *   `BackupFileInvalidError` antes de tocar la base.
 */
export function rebuildBackupDocument(raw: unknown): RebuiltBackup {
  if (!isRecord(raw)) {
    throw new Error('El respaldo no es un objeto JSON.');
  }
  const document = raw as unknown as BackupDocumentV1;
  if (document.version !== 1) {
    throw new Error(`Versión de respaldo no soportada: ${String(document.version)}.`);
  }

  const settings = createSettings(document.settings);

  const categories = document.categories.map((category) => createCategory(category));
  const stores = document.stores.map((store) => createStore(store));
  const products = document.products.map((product) => createProduct(product));

  // Las garantías se validan contra la fecha de compra de SU producto.
  const purchaseDates = new Map(products.map((product) => [product.id, product.purchaseDate]));
  const warranties = document.warranties.map((warranty) => {
    const purchaseDate = purchaseDates.get(warranty.productId);
    if (purchaseDate === undefined) {
      throw new Error(`El respaldo tiene una garantía sin producto: ${warranty.id}.`);
    }
    return createWarranty(warranty, purchaseDate);
  });

  // Los avisos recalculan `fireAt` desde el fin de SU garantía.
  const warrantyEndDates = new Map(
    warranties.map((warranty) => [warranty.id, warranty.endDate]),
  );
  const reminders = document.reminders.map((reminder) => {
    const warrantyEndDate = warrantyEndDates.get(reminder.warrantyId);
    if (warrantyEndDate === undefined) {
      throw new Error(`El respaldo tiene un aviso sin garantía: ${reminder.id}.`);
    }
    return createReminder(reminder, warrantyEndDate);
  });

  // Reclamaciones: nacimiento canónico + transición al estado del respaldo.
  const warrantyById = new Map(warranties.map((warranty) => [warranty.id, warranty]));
  const claims = document.claims.map((claim): Claim => {
    const warranty = warrantyById.get(claim.warrantyId);
    if (warranty === undefined) {
      throw new Error(`El respaldo tiene una reclamación sin garantía: ${claim.id}.`);
    }
    const opened = openClaim(claim, warranty, settings.expiringThresholdDays);
    if (claim.status === 'open') {
      return opened;
    }
    return updateClaimStatus(opened, {
      status: claim.status,
      resolvedAt: claim.resolvedAt,
      resolution: claim.resolution,
      updatedAt: claim.updatedAt,
    });
  });

  const attachments = document.attachments.map((attachment) => createAttachment(attachment));

  return {
    categories,
    stores,
    products,
    warranties,
    reminders,
    claims,
    attachments,
    settings,
  };
}
