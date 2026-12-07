import { createCategory, type Category } from '../../src/categories/domain/entities/category.entity';
import { createStore, type Store } from '../../src/stores/domain/entities/store.entity';
import { createProduct } from '../../src/products/domain/entities/product.entity';
import {
  createWarranty,
  type Warranty,
  type WarrantyType,
} from '../../src/warranties/domain/entities/warranty.entity';
import {
  calculateReminderFireAt,
  createReminder,
  type Reminder,
  type ReminderStatus,
} from '../../src/reminders/domain/entities/reminder.entity';
import { createAttachment } from '../../src/attachments/domain/entities/attachment.entity';
import {
  createSettings,
  type Settings,
} from '../../src/settings/domain/entities/settings.entity';
import { createMoney } from '../../src/shared/domain/value-objects/money.vo';
import type { IsoDate } from '../../src/shared/domain/value-objects/iso-date.vo';
import type { FakeDatabase } from './fake-persistence';

/** Fecha de evaluación del prototipo (SPEC 11). */
export const DEMO_TODAY: IsoDate = '2026-11-19';

/** Fecha fija de creación del catálogo demo. */
const CATALOG_SEED_DATE: IsoDate = '2026-01-01';

/** Offsets de recordatorio del escenario. */
const DEMO_REMINDER_OFFSETS: readonly number[] = [30, 7];

/** Tamaño fijo de los recibos, en bytes. */
const DEMO_RECEIPT_SIZE_BYTES = 204_800;

/** Categorías demo (SPEC 11): ids `category-demo-<slug>`. */
export const DEMO_CATEGORIES: readonly Category[] = [
  createCategory({
    id: 'category-demo-tecnologia',
    name: 'Tecnología',
    icon: 'laptopcomputer',
    color: '#5856D6',
    defaultWarrantyMonths: 12,
    isSystem: true,
    createdAt: CATALOG_SEED_DATE,
  }),
  createCategory({
    id: 'category-demo-electrodomesticos',
    name: 'Electrodomésticos',
    icon: 'refrigerator',
    color: '#FF9500',
    defaultWarrantyMonths: 24,
    isSystem: true,
    createdAt: CATALOG_SEED_DATE,
  }),
  createCategory({
    id: 'category-demo-hogar',
    name: 'Hogar',
    icon: 'house',
    color: '#34C759',
    defaultWarrantyMonths: 12,
    isSystem: true,
    createdAt: CATALOG_SEED_DATE,
  }),
  createCategory({
    id: 'category-demo-herramientas',
    name: 'Herramientas',
    icon: 'wrench.and.screwdriver',
    color: '#8E8E93',
    defaultWarrantyMonths: 24,
    isSystem: true,
    createdAt: CATALOG_SEED_DATE,
  }),
  createCategory({
    id: 'category-demo-deportes',
    name: 'Deportes',
    icon: 'figure.outdoor.cycle',
    color: '#FF2D55',
    defaultWarrantyMonths: 12,
    isSystem: true,
    createdAt: CATALOG_SEED_DATE,
  }),
  createCategory({
    id: 'category-demo-otros',
    name: 'Otros',
    icon: 'shippingbox',
    color: '#AF52DE',
    defaultWarrantyMonths: 12,
    isSystem: true,
    createdAt: CATALOG_SEED_DATE,
  }),
];

/** Tiendas demo: una por compra del prototipo. */
export const DEMO_STORES: readonly Store[] = [
  createStore({ id: 'store-demo-falabella', name: 'Falabella', createdAt: CATALOG_SEED_DATE }),
  createStore({ id: 'store-demo-apple-store', name: 'Apple Store', createdAt: CATALOG_SEED_DATE }),
  createStore({ id: 'store-demo-entel', name: 'Entel', createdAt: CATALOG_SEED_DATE }),
  createStore({ id: 'store-demo-ripley', name: 'Ripley', createdAt: CATALOG_SEED_DATE }),
  createStore({ id: 'store-demo-sodimac', name: 'Sodimac', createdAt: CATALOG_SEED_DATE }),
  createStore({ id: 'store-demo-trek-store', name: 'Trek Store', createdAt: CATALOG_SEED_DATE }),
  createStore({ id: 'store-demo-paris', name: 'Paris', createdAt: CATALOG_SEED_DATE }),
  createStore({ id: 'store-demo-homy', name: 'Homy', createdAt: CATALOG_SEED_DATE }),
];

/** Ajustes del escenario (SPEC 11 + `defaultWarrantyMonths` de SPEC 12). */
export const DEMO_SETTINGS: Settings = createSettings({
  currency: 'CLP',
  locale: 'es-CL',
  reminderOffsetsDays: [30, 7],
  notificationsEnabled: true,
  theme: 'light',
  expiringThresholdDays: 30,
  defaultWarrantyMonths: 12,
});

/** Extensión de garantía del escenario: meses extra o póliza. */
interface DemoExtension {
  readonly type: Extract<WarrantyType, 'store' | 'extended'>;
  readonly months: number;
  readonly provider: string;
}

/** Una fila de la tabla de compras del prototipo. */
interface DemoPurchaseSpec {
  readonly productName: string;
  readonly storeId: string;
  readonly categoryId: string;
  readonly purchaseDate: IsoDate;
  readonly priceClp: number;
  readonly warrantyMonths: number;
  readonly extension?: DemoExtension;
  readonly hasReceipt: boolean;
}

/** Las ocho compras del prototipo, en el orden de la tabla de SPEC 11. */
const DEMO_PURCHASES: readonly DemoPurchaseSpec[] = [
  {
    productName: 'Refrigerador Samsung No Frost',
    storeId: 'store-demo-falabella',
    categoryId: 'category-demo-electrodomesticos',
    purchaseDate: '2024-11-28',
    priceClp: 649990,
    warrantyMonths: 12,
    extension: { type: 'extended', months: 12, provider: 'Falabella Extendida' },
    hasReceipt: true,
  },
  {
    productName: 'MacBook Air M3',
    storeId: 'store-demo-apple-store',
    categoryId: 'category-demo-tecnologia',
    purchaseDate: '2025-12-10',
    priceClp: 1299990,
    warrantyMonths: 12,
    hasReceipt: true,
  },
  {
    productName: 'iPhone 16',
    storeId: 'store-demo-entel',
    categoryId: 'category-demo-tecnologia',
    purchaseDate: '2026-01-15',
    priceClp: 999990,
    warrantyMonths: 12,
    hasReceipt: true,
  },
  {
    productName: 'Lavadora LG 9 kg',
    storeId: 'store-demo-ripley',
    categoryId: 'category-demo-electrodomesticos',
    purchaseDate: '2025-03-15',
    priceClp: 459990,
    warrantyMonths: 24,
    hasReceipt: false,
  },
  {
    productName: 'Taladro Bosch GSB 13',
    storeId: 'store-demo-sodimac',
    categoryId: 'category-demo-herramientas',
    purchaseDate: '2026-09-01',
    priceClp: 89990,
    warrantyMonths: 24,
    hasReceipt: true,
  },
  {
    productName: 'Bicicleta Trek Marlin 5',
    storeId: 'store-demo-trek-store',
    categoryId: 'category-demo-deportes',
    purchaseDate: '2026-04-10',
    priceClp: 549990,
    warrantyMonths: 12,
    extension: { type: 'store', months: 12, provider: 'Trek Store' },
    hasReceipt: true,
  },
  {
    productName: 'Audífonos Sony WH-1000XM5',
    storeId: 'store-demo-paris',
    categoryId: 'category-demo-tecnologia',
    purchaseDate: '2025-06-03',
    priceClp: 329990,
    warrantyMonths: 12,
    hasReceipt: true,
  },
  {
    productName: 'Sofá modular 3 cuerpos',
    storeId: 'store-demo-homy',
    categoryId: 'category-demo-hogar',
    purchaseDate: '2026-02-20',
    priceClp: 789990,
    warrantyMonths: 6,
    hasReceipt: false,
  },
];

/** Id de producto determinista por posición (1–8). */
export function demoProductId(position: number): string {
  return `product-demo-${position}`;
}

/**
 * Siembra el escenario completo del prototipo sobre una `FakeDatabase`:
 * categorías, tiendas, ajustes y las ocho compras con sus garantías
 * (base y extensión), recordatorios `[30, 7]` y recibos.
 *
 * Regla de recordatorios: `fireAt <= DEMO_TODAY` se siembra como `sent`.
 */
export function seedDemoScenario(database: FakeDatabase): void {
  for (const category of DEMO_CATEGORIES) {
    database.collection<Category>('categories').set(category.id, category);
  }
  for (const store of DEMO_STORES) {
    database.collection<Store>('stores').set(store.id, store);
  }
  database.setSettings(DEMO_SETTINGS);

  for (const [position, spec] of DEMO_PURCHASES.entries()) {
    const productId = demoProductId(position + 1);

    database.collection('products').set(
      productId,
      createProduct({
        id: productId,
        name: spec.productName,
        categoryId: spec.categoryId,
        storeId: spec.storeId,
        purchaseDate: spec.purchaseDate,
        purchasePrice: createMoney(spec.priceClp * 100, 'CLP'),
        createdAt: spec.purchaseDate,
        updatedAt: spec.purchaseDate,
      }),
    );

    const baseWarranty: Warranty = createWarranty(
      {
        id: `warranty-demo-${position + 1}-base`,
        productId,
        type: 'manufacturer',
        provider: 'Fabricante',
        startDate: spec.purchaseDate,
        durationMonths: spec.warrantyMonths,
        isArchived: false,
        createdAt: spec.purchaseDate,
        updatedAt: spec.purchaseDate,
      },
      spec.purchaseDate,
    );
    database.collection<Warranty>('warranties').set(baseWarranty.id, baseWarranty);

    let lastWarranty = baseWarranty;
    if (spec.extension !== undefined) {
      const extension: Warranty = createWarranty(
        {
          id: `warranty-demo-${position + 1}-ext`,
          productId,
          type: spec.extension.type,
          provider: spec.extension.provider,
          startDate: lastWarranty.endDate,
          durationMonths: spec.extension.months,
          isArchived: false,
          createdAt: lastWarranty.endDate,
          updatedAt: lastWarranty.endDate,
        },
        spec.purchaseDate,
      );
      database.collection<Warranty>('warranties').set(extension.id, extension);
      lastWarranty = extension;
    }

    for (const offsetDays of DEMO_REMINDER_OFFSETS) {
      const fireAt = calculateReminderFireAt(lastWarranty.endDate, offsetDays);
      const status: ReminderStatus = fireAt <= DEMO_TODAY ? 'sent' : 'scheduled';
      const reminder: Reminder = createReminder(
        {
          id: `reminder-demo-${position + 1}-${offsetDays}`,
          warrantyId: lastWarranty.id,
          offsetDays,
          status,
          createdAt: spec.purchaseDate,
        },
        lastWarranty.endDate,
      );
      database.collection<Reminder>('reminders').set(reminder.id, reminder);
    }

    if (spec.hasReceipt) {
      const receipt = createAttachment({
        id: `attachment-demo-${position + 1}-receipt`,
        ownerType: 'product',
        ownerId: productId,
        kind: 'receipt',
        fileUri: `demo://receipts/${productId}.jpg`,
        fileName: `recibo-${productId}.jpg`,
        mimeType: 'image/jpeg',
        sizeBytes: DEMO_RECEIPT_SIZE_BYTES,
        createdAt: spec.purchaseDate,
      });
      database.collection('attachments').set(receipt.id, receipt);
    }
  }
}
