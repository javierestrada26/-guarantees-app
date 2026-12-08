import type { CategoryRepository } from '@/categories/domain/repositories/category.repository';
import type { StoreRepository } from '@/stores/domain/repositories/store.repository';
import type { ProductRepository } from '@/products/domain/repositories/product.repository';
import type { WarrantyRepository } from '@/warranties/domain/repositories/warranty.repository';
import type { ReminderRepository } from '@/reminders/domain/repositories/reminder.repository';
import type { ClaimRepository } from '@/claims/domain/repositories/claim.repository';
import type { AttachmentRepository } from '@/attachments/domain/repositories/attachment.repository';
import type { SettingsRepository } from '@/settings/domain/repositories/settings.repository';
import type { BackupFileGateway } from '../ports/backup-file-gateway';
import type { Category } from '@/categories/domain/entities/category.entity';
import type { Store } from '@/stores/domain/entities/store.entity';
import type { Product } from '@/products/domain/entities/product.entity';
import type { Warranty } from '@/warranties/domain/entities/warranty.entity';
import type { Reminder } from '@/reminders/domain/entities/reminder.entity';
import type { Claim } from '@/claims/domain/entities/claim.entity';
import type { Attachment } from '@/attachments/domain/entities/attachment.entity';
import type { Settings } from '@/settings/domain/entities/settings.entity';
import type { Clock } from '@/shared/domain/services/clock';
import type { IsoDate } from '@/shared/domain/value-objects/iso-date.vo';

/**
 * Respaldo de la app, versión 1 (SPEC 13).
 *
 * Metadatos completos de las ocho entidades y los ajustes; NO incluye
 * archivos físicos (los `fileUri` se conservan tal cual: restaurar en
 * otro dispositivo muestra esos adjuntos como no disponibles, nunca se
 * exige que el archivo exista).
 */
export interface BackupDocumentV1 {
  readonly version: 1;
  readonly exportedAt: IsoDate;
  readonly categories: readonly Category[];
  readonly stores: readonly Store[];
  readonly products: readonly Product[];
  readonly warranties: readonly Warranty[];
  readonly reminders: readonly Reminder[];
  readonly claims: readonly Claim[];
  readonly attachments: readonly Attachment[];
  readonly settings: Settings;
}

/** Resultado de exportar un respaldo (SPEC 13). */
export interface CreateBackupResult {
  /** Compras incluidas en el respaldo. */
  readonly purchasesCount: number;
}

/** Dependencias de `CreateBackupUseCase`. */
export interface CreateBackupUseCaseDependencies {
  readonly categoryRepository: CategoryRepository;
  readonly storeRepository: StoreRepository;
  readonly productRepository: ProductRepository;
  readonly warrantyRepository: WarrantyRepository;
  readonly reminderRepository: ReminderRepository;
  readonly claimRepository: ClaimRepository;
  readonly attachmentRepository: AttachmentRepository;
  readonly settingsRepository: SettingsRepository;
  /** Escritura del archivo según plataforma (share/descarga). */
  readonly backupFileGateway: BackupFileGateway;
  readonly clock: Clock;
}

/**
 * Exporta un respaldo completo (SPEC 13).
 *
 * Reglas:
 * - Recolecta TODAS las entidades y los ajustes desde los puertos.
 * - El gateway serializa a JSON con indentación 2 y usa el nombre
 *   `garantias-respaldo-<YYYY-MM-DD>.json` (derivado de `exportedAt`).
 * - No incluye archivos físicos: solo sus metadatos y `fileUri`.
 * - Devuelve la cantidad de compras incluidas.
 */
export class CreateBackupUseCase {
  private readonly categoryRepository: CategoryRepository;
  private readonly storeRepository: StoreRepository;
  private readonly productRepository: ProductRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly reminderRepository: ReminderRepository;
  private readonly claimRepository: ClaimRepository;
  private readonly attachmentRepository: AttachmentRepository;
  private readonly settingsRepository: SettingsRepository;
  private readonly backupFileGateway: BackupFileGateway;
  private readonly clock: Clock;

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
    clock,
  }: CreateBackupUseCaseDependencies) {
    this.categoryRepository = categoryRepository;
    this.storeRepository = storeRepository;
    this.productRepository = productRepository;
    this.warrantyRepository = warrantyRepository;
    this.reminderRepository = reminderRepository;
    this.claimRepository = claimRepository;
    this.attachmentRepository = attachmentRepository;
    this.settingsRepository = settingsRepository;
    this.backupFileGateway = backupFileGateway;
    this.clock = clock;
  }

  async execute(): Promise<CreateBackupResult> {
    const [
      categories,
      stores,
      products,
      warranties,
      reminders,
      claims,
      attachments,
    ] = await Promise.all([
      this.categoryRepository.findAll(),
      this.storeRepository.findAll(),
      this.productRepository.findAll(),
      this.warrantyRepository.findAll(),
      this.reminderRepository.findAll(),
      this.claimRepository.findAll(),
      this.attachmentRepository.findAll(),
    ]);
    const settings = await this.settingsRepository.get();

    const document: BackupDocumentV1 = {
      version: 1,
      exportedAt: this.clock.today(),
      categories,
      stores,
      products,
      warranties,
      reminders,
      claims,
      attachments,
      settings,
    };

    await this.backupFileGateway.save(document);

    return { purchasesCount: products.length };
  }
}
