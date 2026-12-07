import { DemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-database';
import {
  DEMO_CATEGORIES,
  DEMO_SETTINGS,
  DEMO_STORES,
  buildDemoPurchase,
  demoProductId,
  seedDemoDatabase,
} from '../../../../src/shared/infrastructure/demo/demo-seed';
import { DEMO_TODAY } from '../../../../src/shared/infrastructure/demo/fixed-clock';
import { InMemoryCategoryRepository } from '../../../../src/categories/infrastructure/repositories/in-memory.category-repository';
import { InMemoryStoreRepository } from '../../../../src/stores/infrastructure/repositories/in-memory.store-repository';
import { InMemoryProductRepository } from '../../../../src/products/infrastructure/repositories/in-memory.product-repository';
import { InMemoryWarrantyRepository } from '../../../../src/warranties/infrastructure/repositories/in-memory.warranty-repository';
import { InMemoryReminderRepository } from '../../../../src/reminders/infrastructure/repositories/in-memory.reminder-repository';
import { InMemoryClaimRepository } from '../../../../src/claims/infrastructure/repositories/in-memory.claim-repository';
import { InMemoryAttachmentRepository } from '../../../../src/attachments/infrastructure/repositories/in-memory.attachment-repository';
import { InMemorySettingsRepository } from '../../../../src/settings/infrastructure/repositories/in-memory.settings-repository';
import { getWarrantyStatus } from '../../../../src/warranties/domain/entities/warranty.entity';
import { DEFAULT_SETTINGS } from '../../../../src/settings/domain/entities/settings.entity';
import { createProduct } from '../../../../src/products/domain/entities/product.entity';
import { createSettings } from '../../../../src/settings/domain/entities/settings.entity';

/** Base sembrada con todos los adaptadores conectados. */
function seededFixture() {
  const database = new DemoDatabase();
  seedDemoDatabase(database);
  return {
    database,
    categories: new InMemoryCategoryRepository(database),
    stores: new InMemoryStoreRepository(database),
    products: new InMemoryProductRepository(database),
    warranties: new InMemoryWarrantyRepository(database),
    reminders: new InMemoryReminderRepository(database),
    claims: new InMemoryClaimRepository(database),
    attachments: new InMemoryAttachmentRepository(database),
    settings: new InMemorySettingsRepository(database),
  };
}

describe('seedDemoDatabase', () => {
  test('DEMO_TODAY es la fecha del prototipo', () => {
    expect(DEMO_TODAY).toBe('2026-11-19');
  });

  test('siembra las seis categorías con los ids de la spec, en orden', async () => {
    const { categories } = seededFixture();

    const found = await categories.findAll();

    expect(found.map((c) => c.id)).toEqual(DEMO_CATEGORIES.map((c) => c.id));
    expect(found.map((c) => c.name)).toEqual([
      'Tecnología',
      'Electrodomésticos',
      'Hogar',
      'Herramientas',
      'Deportes',
      'Otros',
    ]);
    expect(found.every((c) => c.isSystem)).toBe(true);
  });

  test('siembra las ocho tiendas de la tabla', async () => {
    const { stores } = seededFixture();

    const found = await stores.findAll();

    expect(found.map((s) => s.name)).toEqual([
      'Falabella',
      'Apple Store',
      'Entel',
      'Ripley',
      'Sodimac',
      'Trek Store',
      'Paris',
      'Homy',
    ]);
    expect(found).toHaveLength(DEMO_STORES.length);
  });

  test('siembra los ocho productos con los valores exactos de la tabla', async () => {
    const { products } = seededFixture();

    const found = await products.findAll();

    expect(found.map((p) => p.id)).toEqual(Array.from({ length: 8 }, (_, i) => demoProductId(i + 1)));
    expect(found.map((p) => p.name)).toEqual([
      'Refrigerador Samsung No Frost',
      'MacBook Air M3',
      'iPhone 16',
      'Lavadora LG 9 kg',
      'Taladro Bosch GSB 13',
      'Bicicleta Trek Marlin 5',
      'Audífonos Sony WH-1000XM5',
      'Sofá modular 3 cuerpos',
    ]);
    expect(found.map((p) => p.purchaseDate)).toEqual([
      '2024-11-28',
      '2025-12-10',
      '2026-01-15',
      '2025-03-15',
      '2026-09-01',
      '2026-04-10',
      '2025-06-03',
      '2026-02-20',
    ]);
    // Precios en centavos: la tabla está en pesos CLP.
    expect(found.map((p) => p.purchasePrice?.amountCents)).toEqual([
      64999000,
      129999000,
      99999000,
      45999000,
      8999000,
      54999000,
      32999000,
      78999000,
    ]);
    expect(found.every((p) => p.purchasePrice?.currency === 'CLP')).toBe(true);
    expect(found.map((p) => p.categoryId)).toEqual([
      'category-demo-electrodomesticos',
      'category-demo-tecnologia',
      'category-demo-tecnologia',
      'category-demo-electrodomesticos',
      'category-demo-herramientas',
      'category-demo-deportes',
      'category-demo-tecnologia',
      'category-demo-hogar',
    ]);
    expect(found.map((p) => p.storeId)).toEqual([
      'store-demo-falabella',
      'store-demo-apple-store',
      'store-demo-entel',
      'store-demo-ripley',
      'store-demo-sodimac',
      'store-demo-trek-store',
      'store-demo-paris',
      'store-demo-homy',
    ]);
  });

  test('siembra la garantía base de cada compra y las dos extensiones de la tabla', async () => {
    const { warranties } = seededFixture();

    const found = await warranties.findAll();

    // 8 bases + 2 extensiones (refri y bicicleta).
    expect(found).toHaveLength(10);

    const base = found.filter((w) => w.type === 'manufacturer');
    expect(base).toHaveLength(8);
    expect(base.every((w) => w.startDate === w.createdAt)).toBe(true);

    const refriExt = await warranties.findById('warranty-demo-1-ext');
    expect(refriExt?.type).toBe('extended');
    expect(refriExt?.provider).toBe('Falabella Extendida');
    expect(refriExt?.durationMonths).toBe(12);
    // Empieza donde termina la base (2024-11-28 + 12 m).
    expect(refriExt?.startDate).toBe('2025-11-28');
    expect(refriExt?.endDate).toBe('2026-11-28');

    const biciExt = await warranties.findById('warranty-demo-6-ext');
    expect(biciExt?.type).toBe('store');
    expect(biciExt?.durationMonths).toBe(12);
    // Base 2026-04-10 + 12 m = 2027-04-10; extensión hasta 2028-04-10.
    expect(biciExt?.startDate).toBe('2027-04-10');
    expect(biciExt?.endDate).toBe('2028-04-10');
  });

  test('siembra recordatorios 30/7 por compra sobre la última garantía, con la regla de estado', async () => {
    const { database, warranties, reminders } = seededFixture();

    const found = await reminders.findAll();

    // 2 offsets × 8 compras.
    expect(found).toHaveLength(16);
    expect(found.filter((r) => r.offsetDays === 30)).toHaveLength(8);
    expect(found.filter((r) => r.offsetDays === 7)).toHaveLength(8);

    // Los recordatorios cuelgan de la ÚLTIMA garantía de cada compra.
    for (const reminder of found) {
      const warranty = await warranties.findById(reminder.warrantyId);
      expect(warranty).not.toBeNull();
      const chain = await warranties.findByProductId(warranty!.productId);
      const last = chain.reduce((a, b) => (a.endDate <= b.endDate ? b : a));
      expect(reminder.warrantyId).toBe(last.id);
    }

    // Regla: `fireAt <= DEMO_TODAY` se siembra como `sent`.
    const sent = found.filter((r) => r.status === 'sent');
    const scheduled = found.filter((r) => r.status === 'scheduled');
    expect(sent).toHaveLength(6);
    expect(scheduled).toHaveLength(10);
    expect(sent.every((r) => r.fireAt <= DEMO_TODAY)).toBe(true);
    expect(scheduled.every((r) => r.fireAt > DEMO_TODAY)).toBe(true);

    // Casos concretos del prototipo.
    const refri30 = database.collection('reminders').get('reminder-demo-1-30');
    expect(refri30).toMatchObject({ fireAt: '2026-10-29', status: 'sent' });
    const refri7 = database.collection('reminders').get('reminder-demo-1-7');
    expect(refri7).toMatchObject({ fireAt: '2026-11-21', status: 'scheduled' });
  });

  test('siembra los recibos exactamente como los define la spec', async () => {
    const { attachments } = seededFixture();

    const found = await attachments.findAll();

    // Recibos para las posiciones 1, 2, 3, 5, 6 y 7; nada para 4 y 8.
    expect(found).toHaveLength(6);
    expect(found.map((a) => a.ownerId)).toEqual([
      'product-demo-1',
      'product-demo-2',
      'product-demo-3',
      'product-demo-5',
      'product-demo-6',
      'product-demo-7',
    ]);
    expect(found.every((a) => a.ownerType === 'product')).toBe(true);
    expect(found.every((a) => a.kind === 'receipt')).toBe(true);
    expect(found.every((a) => a.mimeType === 'image/jpeg')).toBe(true);
    expect(found.every((a) => a.sizeBytes === 204800)).toBe(true);
    expect(found.every((a) => a.fileUri === `demo://receipts/${a.ownerId}.jpg`)).toBe(true);

    expect(await attachments.findByOwner('product', 'product-demo-4')).toEqual([]);
    expect(await attachments.findByOwner('product', 'product-demo-8')).toEqual([]);
  });

  test('no siembra reclamaciones', async () => {
    const { claims } = seededFixture();

    expect(await claims.findAll()).toEqual([]);
  });

  test('siembra los ajustes demo exactos', async () => {
    const { settings } = seededFixture();

    expect(await settings.get()).toEqual(DEMO_SETTINGS);
    expect(await settings.get()).toEqual({
      currency: 'CLP',
      locale: 'es-CL',
      reminderOffsetsDays: [30, 7],
      notificationsEnabled: true,
      theme: 'light',
      expiringThresholdDays: 30,
      defaultWarrantyMonths: 12,
    });
  });

  test('restablece el estado completo en cada llamada (idempotente)', async () => {
    const { database, products, settings } = seededFixture();
    const beforeProducts = await products.findAll();

    // Mutaciones del usuario tras el arranque.
    await products.save(
      createProduct({
        id: 'product-usuario',
        name: 'Compra del usuario',
        categoryId: 'category-demo-otros',
        purchaseDate: DEMO_TODAY,
        createdAt: DEMO_TODAY,
        updatedAt: DEMO_TODAY,
      }),
    );
    await settings.save(
      createSettings({
        ...DEFAULT_SETTINGS,
        currency: 'USD',
        locale: 'en-US',
      }),
    );

    seedDemoDatabase(database);

    expect(await products.findAll()).toEqual(beforeProducts);
    expect(await products.findById('product-usuario')).toBeNull();
    expect(await settings.get()).toEqual(DEMO_SETTINGS);
  });

  test('los estados derivados coinciden con el prototipo a 2026-11-19', async () => {
    const { products, warranties } = seededFixture();

    const all = await products.findAll();
    const statuses = all.map((p) => {
      const chain = warranties.findByProductId(p.id);
      return chain.then((ws) => {
        expect(ws.length).toBeGreaterThan(0);
        const last = ws.reduce((a, b) => (a.endDate <= b.endDate ? b : a));
        return getWarrantyStatus(last, DEMO_TODAY, 30);
      });
    });
    const resolved = await Promise.all(statuses);

    expect(resolved).toEqual([
      'expiring', // refrigerador: póliza vence 2026-11-28
      'expiring', // macbook: 2026-12-10
      'active', // iphone: 2027-01-15
      'active', // lavadora: 2027-03-15
      'active', // taladro: 2028-09-01
      'active', // bicicleta: 2028-04-10
      'expired', // audífonos: 2026-06-03
      'expired', // sofá: 2026-08-20
    ]);
    expect(resolved.filter((s) => s === 'active')).toHaveLength(4);
    expect(resolved.filter((s) => s === 'expiring')).toHaveLength(2);
    expect(resolved.filter((s) => s === 'expired')).toHaveLength(2);

    // Dinero protegido: suma de precios de las no vencidas (en pesos CLP).
    const protectedClp = all
      .filter((p, i) => resolved[i] !== 'expired')
      .reduce((sum, p) => sum + (p.purchasePrice?.amountCents ?? 0), 0);
    expect(protectedClp).toBe(404994000);
  });

  test('buildDemoPurchase reproduce cada fila de la tabla de forma aislada', () => {
    const seeded = buildDemoPurchase(1, {
      productName: 'Refrigerador Samsung No Frost',
      storeId: 'store-demo-falabella',
      categoryId: 'category-demo-electrodomesticos',
      purchaseDate: '2024-11-28',
      priceClp: 649990,
      warrantyMonths: 12,
      extension: { type: 'extended', months: 12, provider: 'Falabella Extendida' },
      hasReceipt: true,
    });

    expect(seeded.product.id).toBe('product-demo-1');
    expect(seeded.warranties).toHaveLength(2);
    expect(seeded.reminders.map((r) => r.id)).toEqual([
      'reminder-demo-1-30',
      'reminder-demo-1-7',
    ]);
    expect(seeded.receipt?.id).toBe('attachment-demo-1-receipt');
  });
});
