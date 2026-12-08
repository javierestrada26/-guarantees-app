import type { Product } from '../../src/products/domain/entities/product.entity';
import type { Category } from '../../src/categories/domain/entities/category.entity';
import type { Store } from '../../src/stores/domain/entities/store.entity';
import type { Warranty } from '../../src/warranties/domain/entities/warranty.entity';
import type { Reminder } from '../../src/reminders/domain/entities/reminder.entity';
import type { Claim } from '../../src/claims/domain/entities/claim.entity';
import type { Attachment } from '../../src/attachments/domain/entities/attachment.entity';
import {
  DEFAULT_SETTINGS,
  type Settings,
} from '../../src/settings/domain/entities/settings.entity';
import type { ProductRepository } from '../../src/products/domain/repositories/product.repository';
import type { CategoryRepository } from '../../src/categories/domain/repositories/category.repository';
import type { StoreRepository } from '../../src/stores/domain/repositories/store.repository';
import type { WarrantyRepository } from '../../src/warranties/domain/repositories/warranty.repository';
import type { ReminderRepository } from '../../src/reminders/domain/repositories/reminder.repository';
import type { ClaimRepository } from '../../src/claims/domain/repositories/claim.repository';
import type { AttachmentRepository } from '../../src/attachments/domain/repositories/attachment.repository';
import type {
  FileStorage,
  SaveFileInput,
  StoredFile,
} from '../../src/attachments/domain/services/file-storage';
import type {
  NotificationScheduler,
  ReminderNotificationInput,
} from '../../src/reminders/domain/services/notification-scheduler';
import type { SettingsRepository } from '../../src/settings/domain/repositories/settings.repository';
import type { TransactionManager } from '../../src/shared/application/ports/transaction-manager';

/**
 * Estado en memoria que respalda los dobles de repositorio (SPEC 12).
 *
 * Sucesor de los adaptadores demo dentro de las pruebas: la misma
 * semántica (colecciones por id en orden de inserción, fila única de
 * ajustes, instantáneos profundos para el rollback), pero viviendo en
 * `tests/helpers/` — nada de esto existe en el runtime de la app.
 */
export type FakeCollectionName =
  | 'attachments'
  | 'categories'
  | 'claims'
  | 'products'
  | 'reminders'
  | 'stores'
  | 'warranties';

const COLLECTION_NAMES: readonly FakeCollectionName[] = [
  'attachments',
  'categories',
  'claims',
  'products',
  'reminders',
  'stores',
  'warranties',
];

/** Copia profunda de valores serializables; tolera `undefined`. */
function deepClone<T>(value: T): T {
  if (value === undefined) {
    return value;
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Instantáneo completo del estado: solo lo usa `FakeDatabase.restore`. */
export interface FakeSnapshot {
  readonly collections: Readonly<
    Record<FakeCollectionName, ReadonlyArray<readonly [string, unknown]>>
  >;
  readonly settings: unknown;
}

export class FakeDatabase {
  private readonly collections: Record<
    FakeCollectionName,
    Map<string, unknown>
  > = {
    attachments: new Map(),
    categories: new Map(),
    claims: new Map(),
    products: new Map(),
    reminders: new Map(),
    stores: new Map(),
    warranties: new Map(),
  };
  private settings: unknown;

  collection<T>(name: FakeCollectionName): Map<string, T> {
    return this.collections[name] as Map<string, T>;
  }

  getSettings<T>(): T | undefined {
    return this.settings as T | undefined;
  }

  setSettings(settings: unknown): void {
    this.settings = settings;
  }

  snapshot(): FakeSnapshot {
    const collections = {} as Record<
      FakeCollectionName,
      ReadonlyArray<readonly [string, unknown]>
    >;
    for (const name of COLLECTION_NAMES) {
      collections[name] = [...this.collections[name].entries()].map(
        ([id, value]) => [id, deepClone(value)] as const,
      );
    }
    return { collections, settings: deepClone(this.settings) };
  }

  restore(snapshot: FakeSnapshot): void {
    for (const name of COLLECTION_NAMES) {
      this.collections[name] = new Map(
        snapshot.collections[name].map(
          ([id, value]) => [id, deepClone(value)] as const,
        ),
      );
    }
    this.settings = deepClone(snapshot.settings);
  }
}

/**
 * Doble del puerto `TransactionManager` sobre `FakeDatabase`: la primera
 * llamada define la unidad atómica (instantáneo) y las anidadas se unen
 * a ella; un fallo restaura el instantáneo y propaga el error original.
 */
export class FakeTransactionManager implements TransactionManager {
  private readonly database: FakeDatabase;
  private depth = 0;

  constructor(database: FakeDatabase) {
    this.database = database;
  }

  async runInTransaction<T>(operation: () => Promise<T>): Promise<T> {
    if (this.depth > 0) {
      return operation();
    }

    const snapshot: FakeSnapshot = this.database.snapshot();
    this.depth = 1;
    try {
      return await operation();
    } catch (error) {
      this.database.restore(snapshot);
      // El puerto exige propagar el error original sin envolverlo.
      throw error;
    } finally {
      this.depth = 0;
    }
  }
}

export class FakeCategoryRepository implements CategoryRepository {
  constructor(private readonly database: FakeDatabase) {}

  async findById(id: string): Promise<Category | null> {
    return this.database.collection<Category>('categories').get(id) ?? null;
  }

  async findAll(): Promise<readonly Category[]> {
    return [...this.database.collection<Category>('categories').values()];
  }

  async save(category: Category): Promise<void> {
    this.database.collection<Category>('categories').set(category.id, category);
  }

  async delete(id: string): Promise<void> {
    this.database.collection<Category>('categories').delete(id);
  }
}

export class FakeStoreRepository implements StoreRepository {
  constructor(private readonly database: FakeDatabase) {}

  async findById(id: string): Promise<Store | null> {
    return this.database.collection<Store>('stores').get(id) ?? null;
  }

  async findAll(): Promise<readonly Store[]> {
    return [...this.database.collection<Store>('stores').values()];
  }

  async save(store: Store): Promise<void> {
    this.database.collection<Store>('stores').set(store.id, store);
  }

  async delete(id: string): Promise<void> {
    this.database.collection<Store>('stores').delete(id);
  }
}

export class FakeProductRepository implements ProductRepository {
  constructor(private readonly database: FakeDatabase) {}

  async findById(id: string): Promise<Product | null> {
    return this.database.collection<Product>('products').get(id) ?? null;
  }

  async findAll(): Promise<readonly Product[]> {
    return [...this.database.collection<Product>('products').values()];
  }

  async findByCategoryId(categoryId: string): Promise<readonly Product[]> {
    return this.findAll().then((products) =>
      products.filter((product) => product.categoryId === categoryId),
    );
  }

  async findByStoreId(storeId: string): Promise<readonly Product[]> {
    return this.findAll().then((products) =>
      products.filter((product) => product.storeId === storeId),
    );
  }

  async save(product: Product): Promise<void> {
    this.database.collection<Product>('products').set(product.id, product);
  }

  async delete(id: string): Promise<void> {
    this.database.collection<Product>('products').delete(id);
  }
}

export class FakeWarrantyRepository implements WarrantyRepository {
  constructor(private readonly database: FakeDatabase) {}

  async findById(id: string): Promise<Warranty | null> {
    return this.database.collection<Warranty>('warranties').get(id) ?? null;
  }

  async findAll(): Promise<readonly Warranty[]> {
    return [...this.database.collection<Warranty>('warranties').values()];
  }

  async findByProductId(productId: string): Promise<readonly Warranty[]> {
    return this.findAll().then((warranties) =>
      warranties.filter((warranty) => warranty.productId === productId),
    );
  }

  async save(warranty: Warranty): Promise<void> {
    this.database.collection<Warranty>('warranties').set(warranty.id, warranty);
  }

  async delete(id: string): Promise<void> {
    this.database.collection<Warranty>('warranties').delete(id);
  }
}

export class FakeReminderRepository implements ReminderRepository {
  constructor(private readonly database: FakeDatabase) {}

  async findById(id: string): Promise<Reminder | null> {
    return this.database.collection<Reminder>('reminders').get(id) ?? null;
  }

  async findAll(): Promise<readonly Reminder[]> {
    return [...this.database.collection<Reminder>('reminders').values()];
  }

  async findByWarrantyId(warrantyId: string): Promise<readonly Reminder[]> {
    return this.findAll().then((reminders) =>
      reminders.filter((reminder) => reminder.warrantyId === warrantyId),
    );
  }

  async save(reminder: Reminder): Promise<void> {
    this.database.collection<Reminder>('reminders').set(reminder.id, reminder);
  }

  async delete(id: string): Promise<void> {
    this.database.collection<Reminder>('reminders').delete(id);
  }
}

export class FakeClaimRepository implements ClaimRepository {
  constructor(private readonly database: FakeDatabase) {}

  async findById(id: string): Promise<Claim | null> {
    return this.database.collection<Claim>('claims').get(id) ?? null;
  }

  async findAll(): Promise<readonly Claim[]> {
    return [...this.database.collection<Claim>('claims').values()];
  }

  async findByWarrantyId(warrantyId: string): Promise<readonly Claim[]> {
    return this.findAll().then((claims) =>
      claims.filter((claim) => claim.warrantyId === warrantyId),
    );
  }

  async save(claim: Claim): Promise<void> {
    this.database.collection<Claim>('claims').set(claim.id, claim);
  }

  async delete(id: string): Promise<void> {
    this.database.collection<Claim>('claims').delete(id);
  }
}

export class FakeAttachmentRepository implements AttachmentRepository {
  constructor(private readonly database: FakeDatabase) {}

  async findById(id: string): Promise<Attachment | null> {
    return this.database.collection<Attachment>('attachments').get(id) ?? null;
  }

  async findAll(): Promise<readonly Attachment[]> {
    return [...this.database.collection<Attachment>('attachments').values()];
  }

  async findByOwner(
    ownerType: 'product' | 'warranty' | 'claim',
    ownerId: string,
  ): Promise<readonly Attachment[]> {
    return this.findAll().then((attachments) =>
      attachments.filter(
        (attachment) =>
          attachment.ownerType === ownerType && attachment.ownerId === ownerId,
      ),
    );
  }

  async save(attachment: Attachment): Promise<void> {
    this.database
      .collection<Attachment>('attachments')
      .set(attachment.id, attachment);
  }

  async delete(id: string): Promise<void> {
    this.database.collection<Attachment>('attachments').delete(id);
  }
}

/**
 * Doble de `SettingsRepository`: devuelve `DEFAULT_SETTINGS` mientras no
 * se haya guardado nada (el estado "sin configurar" nunca sale del
 * repositorio) y una fila única después del primer `save`.
 */
export class FakeSettingsRepository implements SettingsRepository {
  constructor(private readonly database: FakeDatabase) {}

  async get(): Promise<Settings> {
    return this.database.getSettings<Settings>() ?? DEFAULT_SETTINGS;
  }

  async save(settings: Settings): Promise<void> {
    this.database.setSettings(settings);
  }
}

/**
 * Doble del puerto `NotificationScheduler` (SPEC 13): registra cada
 * llamada y expone perillas para decidir el permiso y los fallos sin
 * tocar `expo-notificaciones` ni la plataforma.
 */
export class FakeNotificationScheduler implements NotificationScheduler {
  /** Perilla: ¿el sistema concede el permiso? */
  public permissionGranted = false;
  /** Perilla: `schedule` lanza para simular una programación fallida. */
  public failScheduling = false;
  /** Perilla: `cancel` lanza para simular una cancelación fallida. */
  public failCancelling = false;
  /** Entradas recibidas por `schedule`, en orden. */
  public readonly scheduledInputs: ReminderNotificationInput[] = [];
  /** Ids recibidos por `cancel`, en orden. */
  public readonly cancelledIds: string[] = [];
  private nextId = 0;

  async requestPermission(): Promise<boolean> {
    return this.permissionGranted;
  }

  async schedule(input: ReminderNotificationInput): Promise<string> {
    if (this.failScheduling) {
      throw new Error('No se pudo programar la notificación.');
    }
    this.scheduledInputs.push(input);
    this.nextId += 1;
    return `notification-${this.nextId}`;
  }

  async cancel(notificationId: string): Promise<void> {
    this.cancelledIds.push(notificationId);
    if (this.failCancelling) {
      throw new Error('No se pudo cancelar la notificación.');
    }
  }
}

/**
 * Doble de `Clock`: fecha fija para pruebas deterministas.
 */
export function fixedClock(today: string): { today(): string } {
  return { today: () => today };
}

/**
 * Doble de `IdGenerator`: ids secuenciales predecibles
 * (`<prefijo>-1`, `<prefijo>-2`, ...).
 */
export class SequentialIdGenerator {
  private next = 1;

  constructor(private readonly prefix: string) {}

  generate(): string {
    const id = `${this.prefix}-${this.next}`;
    this.next += 1;
    return id;
  }
}

/**
 * Doble del puerto `FileStorage` (SPEC 13): guarda los archivos en
 * memoria con URIs `fake-file://` para que las pruebas de casos de uso
 * verifiquen el contrato sin tocar el sistema de archivos ni
 * IndexedDB. La persistencia real se valida en dispositivo y con
 * Playwright, nunca dentro de Jest.
 */
export class FakeFileStorage implements FileStorage {
  private readonly files = new Map<string, StoredFile>();

  /** Perilla: `remove` lanza para simular un borrado fallido (SPEC 13). */
  public failRemoving = false;

  constructor(private readonly idGenerator: { generate(): string }) {}

  async save(input: SaveFileInput): Promise<StoredFile> {
    const stored: StoredFile = {
      fileUri: `fake-file://${this.idGenerator.generate()}`,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.sourceUri.length,
    };
    this.files.set(stored.fileUri, stored);
    return { ...stored };
  }

  async remove(fileUri: string): Promise<void> {
    // Solo falla sobre archivos que este almacenamiento posee: los URI
    // de otra plataforma son no-op silencioso, como en los adaptadores.
    if (this.failRemoving && this.files.has(fileUri)) {
      throw new Error('No se pudo borrar del almacenamiento.');
    }
    this.files.delete(fileUri);
  }

  async exists(fileUri: string): Promise<boolean> {
    return this.files.has(fileUri);
  }
}
