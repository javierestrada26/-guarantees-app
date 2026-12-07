/**
 * Seed de los datos demo (SPEC 11).
 *
 * Replica las ocho compras del prototipo contra los contratos de dominio:
 * cada compra crea su `Product`, su `Warranty` base, sus recordatorios para
 * los offsets `[30, 7]` y, cuando la tabla lo indica, el adjunto del recibo.
 * `DEMO_TODAY` ('2026-11-19') fija la fecha de evaluación.
 *
 * `seedDemoDatabase` restablece el estado completo en cada llamada: la app
 * lo invoca en cada arranque para que las capturas y las pruebas sean
 * deterministas (las mutaciones del usuario no sobreviven a un reinicio).
 */

import { createCategory, type Category } from '../../../categories/domain/entities/category.entity';
import { createStore, type Store } from '../../../stores/domain/entities/store.entity';
import {
  createProduct,
  type Product,
} from '../../../products/domain/entities/product.entity';
import {
  createWarranty,
  type Warranty,
  type WarrantyType,
} from '../../../warranties/domain/entities/warranty.entity';
import {
  calculateReminderFireAt,
  createReminder,
  type Reminder,
  type ReminderStatus,
} from '../../../reminders/domain/entities/reminder.entity';
import {
  createAttachment,
  type Attachment,
} from '../../../attachments/domain/entities/attachment.entity';
import {
  createSettings,
  type Settings,
} from '../../../settings/domain/entities/settings.entity';
import { createMoney } from '../../domain/value-objects/money.vo';
import type { IsoDate } from '../../domain/value-objects/iso-date.vo';
import { DEMO_TODAY } from './fixed-clock';
import type { DemoDatabase } from './demo-database';

/** Fecha fija de creación del catálogo demo (anterior a todas las compras). */
const CATALOG_SEED_DATE: IsoDate = '2026-01-01';

/** Offsets de recordatorio del seed (los ajustes demo declaran [30, 7]). */
const DEMO_REMINDER_OFFSETS: readonly number[] = [30, 7];

/** Tamaño fijo de los recibos demo, en bytes. */
const DEMO_RECEIPT_SIZE_BYTES = 204_800;

/**
 * Categorías demo (SPEC 11): ids deterministas `category-demo-<slug>`.
 * El «código de tarjeta» (TEC, ELE, …) es una derivación de presentación,
 * no un campo de la entidad.
 */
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

/** Extensión de garantía del seed: meses extra (`store`) o póliza (`extended`). */
interface DemoExtension {
  readonly type: Extract<WarrantyType, 'store' | 'extended'>;
  readonly months: number;
  readonly provider: string;
}

/** Una fila de la tabla de compras demo de la spec. */
export interface DemoPurchaseSpec {
  readonly productName: string;
  readonly storeId: string;
  readonly categoryId: string;
  readonly purchaseDate: IsoDate;
  /** Precio en pesos CLP (la entidad lo guarda en centavos). */
  readonly priceClp: number;
  readonly warrantyMonths: number;
  readonly extension?: DemoExtension;
  readonly hasReceipt: boolean;
}

/**
 * Las ocho compras del prototipo, en el orden de la tabla de la spec.
 * Los ids de producto son `product-demo-<n>` con `n` = posición (1–8).
 */
export const DEMO_PURCHASES: readonly DemoPurchaseSpec[] = [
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

/** Ajustes demo iniciales (SPEC 11). */
export const DEMO_SETTINGS: Settings = createSettings({
  currency: 'CLP',
  locale: 'es-CL',
  reminderOffsetsDays: [30, 7],
  notificationsEnabled: true,
  theme: 'light',
  expiringThresholdDays: 30,
  defaultWarrantyMonths: 12,
});

/** Id de producto determinista por posición en la tabla. */
export function demoProductId(position: number): string {
  return `product-demo-${position}`;
}

/**
 * Estado de una compra tras el sembrado: filas completas ya factorizadas.
 * Lo consumen las pruebas para verificar el seed exacto.
 */
export interface SeededPurchase {
  readonly product: Product;
  readonly warranties: readonly Warranty[];
  readonly reminders: readonly Reminder[];
  readonly receipt: Attachment | null;
}

/**
 * Construye las filas de una compra de la tabla (sin tocar la base).
 * Exportado para que las pruebas verifiquen los valores exactos.
 */
export function buildDemoPurchase(position: number, spec: DemoPurchaseSpec): SeededPurchase {
  const productId = demoProductId(position);

  const product: Product = createProduct({
    id: productId,
    name: spec.productName,
    categoryId: spec.categoryId,
    storeId: spec.storeId,
    purchaseDate: spec.purchaseDate,
    purchasePrice: createMoney(spec.priceClp * 100, 'CLP'),
    createdAt: spec.purchaseDate,
    updatedAt: spec.purchaseDate,
  });

  const baseWarranty: Warranty = createWarranty(
    {
      id: `warranty-demo-${position}-base`,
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

  const warranties: Warranty[] = [baseWarranty];

  if (spec.extension) {
    // La extensión empieza donde termina la última garantía existente.
    const last = warranties[warranties.length - 1];
    warranties.push(
      createWarranty(
        {
          id: `warranty-demo-${position}-ext`,
          productId,
          type: spec.extension.type,
          provider: spec.extension.provider,
          startDate: last.endDate,
          durationMonths: spec.extension.months,
          isArchived: false,
          createdAt: last.endDate,
          updatedAt: last.endDate,
        },
        spec.purchaseDate,
      ),
    );
  }

  // Los recordatorios cuelgan de la última garantía: vencen con el fin
  // de la cobertura total de la compra, igual que el prototipo.
  const lastWarranty = warranties[warranties.length - 1];

  const reminders: Reminder[] = DEMO_REMINDER_OFFSETS.map((offsetDays) => {
    // Regla del seed: `fireAt <= DEMO_TODAY` se siembra como enviada.
    // (Las fechas ISO comparan correctamente lexicográficamente.)
    const fireAt = calculateReminderFireAt(lastWarranty.endDate, offsetDays);
    const status: ReminderStatus = fireAt <= DEMO_TODAY ? 'sent' : 'scheduled';
    return createReminder(
      {
        id: `reminder-demo-${position}-${offsetDays}`,
        warrantyId: lastWarranty.id,
        offsetDays,
        status,
        createdAt: spec.purchaseDate,
      },
      lastWarranty.endDate,
    );
  });

  const receipt: Attachment | null = spec.hasReceipt
    ? createAttachment({
        id: `attachment-demo-${position}-receipt`,
        ownerType: 'product',
        ownerId: productId,
        kind: 'receipt',
        fileUri: `demo://receipts/${productId}.jpg`,
        fileName: `recibo-${productId}.jpg`,
        mimeType: 'image/jpeg',
        sizeBytes: DEMO_RECEIPT_SIZE_BYTES,
        createdAt: spec.purchaseDate,
      })
    : null;

  return { product, warranties, reminders, receipt };
}

/**
 * Restablece y siembra la base demo completa: categorías, tiendas, las ocho
 * compras (productos, garantías, recordatorios y recibos) y los ajustes.
 * Idempotente: parte de un estado vacío en cada llamada.
 */
export function seedDemoDatabase(database: DemoDatabase): void {
  database.clear();

  const categories = database.collection<Category>('categories');
  for (const category of DEMO_CATEGORIES) {
    categories.set(category.id, category);
  }

  const stores = database.collection<Store>('stores');
  for (const store of DEMO_STORES) {
    stores.set(store.id, store);
  }

  const products = database.collection<Product>('products');
  const warranties = database.collection<Warranty>('warranties');
  const reminders = database.collection<Reminder>('reminders');
  const attachments = database.collection<Attachment>('attachments');

  DEMO_PURCHASES.forEach((spec, index) => {
    const seeded = buildDemoPurchase(index + 1, spec);

    products.set(seeded.product.id, seeded.product);
    for (const warranty of seeded.warranties) {
      warranties.set(warranty.id, warranty);
    }
    for (const reminder of seeded.reminders) {
      reminders.set(reminder.id, reminder);
    }
    if (seeded.receipt) {
      attachments.set(seeded.receipt.id, seeded.receipt);
    }
  });

  database.setSettings(DEMO_SETTINGS);
}
