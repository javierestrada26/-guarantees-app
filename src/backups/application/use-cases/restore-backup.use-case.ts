import type { CategoryRepository } from '@/categories/domain/repositories/category.repository';
import type { StoreRepository } from '@/stores/domain/repositories/store.repository';
import type { ProductRepository } from '@/products/domain/repositories/product.repository';
import type { WarrantyRepository } from '@/warranties/domain/repositories/warranty.repository';
import type { ReminderRepository } from '@/reminders/domain/repositories/reminder.repository';
import type { ClaimRepository } from '@/claims/domain/repositories/claim.repository';
import type { AttachmentRepository } from '@/attachments/domain/repositories/attachment.repository';
import type { SettingsRepository } from '@/settings/domain/repositories/settings.repository';
import type { BackupFileGateway } from '../ports/backup-file-gateway';
import {
  rebuildBackupDocument,
  type RebuiltBackup,
} from '../services/backup-document-rebuild';
import type { TransactionManager } from '@/shared/application/ports/transaction-manager';
import { BackupFileInvalidError } from '@/shared/application/errors/application.errors';

/** Resultado de restaurar un respaldo (SPEC 13). */
export interface RestoreBackupResult {
  /** `false` cuando el usuario canceló la selección del archivo. */
  readonly restored: boolean;
  /** Compras restauradas; `0` si se canceló. */
  readonly purchasesCount: number;
}

/** Dependencias de `RestoreBackupUseCase`. */
export interface RestoreBackupUseCaseDependencies {
  readonly categoryRepository: CategoryRepository;
  readonly storeRepository: StoreRepository;
  readonly productRepository: ProductRepository;
  readonly warrantyRepository: WarrantyRepository;
  readonly reminderRepository: ReminderRepository;
  readonly claimRepository: ClaimRepository;
  readonly attachmentRepository: AttachmentRepository;
  readonly settingsRepository: SettingsRepository;
  /** Lectura del archivo según plataforma (selector de archivos). */
  readonly backupFileGateway: BackupFileGateway;
  readonly transactionManager: TransactionManager;
}

/**
 * Restaura un respaldo (SPEC 13).
 *
 * La confirmación previa es decisión de la UI: este caso de uso se
 * ejecuta cuando el usuario ya decidió.
 *
 * Reglas:
 * - `load` en `null` (selección cancelada) no cambia nada:
 *   `restored: false`.
 * - Valida el documento COMPLETO antes de tocar la base: versión 1 y
 *   cada entidad reconstruida con su factoría canónica. Cualquier fallo
 *   (archivo vacío, JSON ilegible, versión distinta, entidad inválida)
 *   lanza `BackupFileInvalidError` y no deja estado parcial.
 * - Reemplaza todos los datos actuales en UNA transacción: borra lo
 *   existente en orden inverso de dependencias y guarda lo restaurado
 *   en orden de dependencias.
 * - Conserva los ids y los `fileUri` originales; no exige que los
 *   archivos existan (la UI muestra los adjuntos ausentes como no
 *   disponibles).
 * - Las categorías del sistema ni se borran ni se reescriben: son
 *   semillas protegidas por triggers (SPEC 12) que ya existen localmente
 *   con ids fijos; el documento las valida igual que al resto.
 * - Devuelve la cantidad de compras restauradas.
 */
export class RestoreBackupUseCase {
  private readonly categoryRepository: CategoryRepository;
  private readonly storeRepository: StoreRepository;
  private readonly productRepository: ProductRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly reminderRepository: ReminderRepository;
  private readonly claimRepository: ClaimRepository;
  private readonly attachmentRepository: AttachmentRepository;
  private readonly settingsRepository: SettingsRepository;
  private readonly backupFileGateway: BackupFileGateway;
  private readonly transactionManager: TransactionManager;

  constructor({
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
  }: RestoreBackupUseCaseDependencies) {
    this.categoryRepository = categoryRepository;
    this.storeRepository = storeRepository;
    this.productRepository = productRepository;
    this.warrantyRepository = warrantyRepository;
    this.reminderRepository = reminderRepository;
    this.claimRepository = claimRepository;
    this.attachmentRepository = attachmentRepository;
    this.settingsRepository = settingsRepository;
    this.backupFileGateway = backupFileGateway;
    this.transactionManager = transactionManager;
  }

  async execute(): Promise<RestoreBackupResult> {
    let raw: Awaited<ReturnType<BackupFileGateway['load']>>;
    try {
      raw = await this.backupFileGateway.load();
    } catch {
      // Archivo vacío o JSON ilegible: mismo mensaje honesto.
      throw new BackupFileInvalidError('Archivo JSON no válido');
    }
    if (raw === null) {
      // El usuario canceló la selección: nada que hacer.
      return { restored: false, purchasesCount: 0 };
    }

    // Validación completa ANTES de la transacción: un documento inválido
    // no deja ni un cambio parcial.
    let rebuilt: RebuiltBackup;
    try {
      rebuilt = rebuildBackupDocument(raw);
    } catch {
      // Versión distinta o entidad inválida: mismo mensaje honesto.
      throw new BackupFileInvalidError('Archivo JSON no válido');
    }

    await this.transactionManager.runInTransaction(async () => {
      await this.deleteCurrentData();
      await this.saveRestoredData(rebuilt);
    });

    return { restored: true, purchasesCount: rebuilt.products.length };
  }

  /**
   * Borra los datos actuales en orden inverso de dependencias.
   *
   * Las categorías del sistema NO se borran: son semillas de la app que
   * la base protege con triggers (SPEC 12) y que siempre existen con ids
   * fijos, como hace la restauración de ejemplo con tiendas y
   * categorías. El respaldo las conserva en el documento, pero la base
   * local ya las tiene.
   */
  private async deleteCurrentData(): Promise<void> {
    for (const attachment of await this.attachmentRepository.findAll()) {
      await this.attachmentRepository.delete(attachment.id);
    }
    for (const claim of await this.claimRepository.findAll()) {
      await this.claimRepository.delete(claim.id);
    }
    for (const reminder of await this.reminderRepository.findAll()) {
      await this.reminderRepository.delete(reminder.id);
    }
    for (const warranty of await this.warrantyRepository.findAll()) {
      await this.warrantyRepository.delete(warranty.id);
    }
    for (const product of await this.productRepository.findAll()) {
      await this.productRepository.delete(product.id);
    }
    for (const store of await this.storeRepository.findAll()) {
      await this.storeRepository.delete(store.id);
    }
    for (const category of await this.categoryRepository.findAll()) {
      if (category.isSystem) {
        continue; // Semilla del sistema: inmutable, no se borra.
      }
      await this.categoryRepository.delete(category.id);
    }
  }

  /**
   * Guarda lo restaurado en orden de dependencias.
   *
   * Las categorías del sistema del documento NO se reescriben: ya existen
   * localmente con ids fijos y los triggers de la base las declaran
   * inmutables (SPEC 12). Los productos restaurados las referencian por
   * id igual que antes; solo las categorías de usuario se reemplazan.
   */
  private async saveRestoredData(rebuilt: RebuiltBackup): Promise<void> {
    for (const category of rebuilt.categories) {
      if (category.isSystem) {
        continue; // Semilla local idéntica: reescribirla violaría el guard.
      }
      await this.categoryRepository.save(category);
    }
    for (const store of rebuilt.stores) {
      await this.storeRepository.save(store);
    }
    for (const product of rebuilt.products) {
      await this.productRepository.save(product);
    }
    for (const warranty of rebuilt.warranties) {
      await this.warrantyRepository.save(warranty);
    }
    for (const reminder of rebuilt.reminders) {
      await this.reminderRepository.save(reminder);
    }
    for (const claim of rebuilt.claims) {
      await this.claimRepository.save(claim);
    }
    for (const attachment of rebuilt.attachments) {
      await this.attachmentRepository.save(attachment);
    }
    await this.settingsRepository.save(rebuilt.settings);
  }
}
