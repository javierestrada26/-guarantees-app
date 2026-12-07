import {
  createWarranty,
  type Warranty,
} from '../../../../src/warranties/domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../../../src/warranties/domain/repositories/warranty.repository';
import { InMemoryWarrantyRepository } from '../../../../src/warranties/infrastructure/repositories/in-memory.warranty-repository';
import { DemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-database';

const PURCHASE_DATE = '2026-11-15';

function warranty(id: string, productId: string, months = 12): Warranty {
  return createWarranty(
    {
      id,
      productId,
      type: 'manufacturer',
      provider: 'Fabricante',
      startDate: PURCHASE_DATE,
      durationMonths: months,
      isArchived: false,
      createdAt: PURCHASE_DATE,
      updatedAt: PURCHASE_DATE,
    },
    PURCHASE_DATE,
  );
}

function createRepository(): { database: DemoDatabase; repository: WarrantyRepository } {
  const database = new DemoDatabase();
  const repository: WarrantyRepository = new InMemoryWarrantyRepository(database);
  return { database, repository };
}

describe('InMemoryWarrantyRepository', () => {
  test('findById devuelve la garantía guardada y null si no existe', async () => {
    const { repository } = createRepository();
    const base = warranty('warranty-1', 'product-tv');
    await repository.save(base);

    expect(await repository.findById('warranty-1')).toEqual(base);
    expect(await repository.findById('warranty-x')).toBeNull();
  });

  test('findAll conserva el orden de inserción', async () => {
    const { repository } = createRepository();
    const first = warranty('warranty-1', 'product-tv');
    const second = warranty('warranty-2', 'product-horno');
    await repository.save(first);
    await repository.save(second);

    expect(await repository.findAll()).toEqual([first, second]);
  });

  test('findByProductId filtra por producto exacto', async () => {
    const { repository } = createRepository();
    await repository.save(warranty('warranty-1', 'product-tv'));
    await repository.save(warranty('warranty-2', 'product-horno'));
    await repository.save(warranty('warranty-3', 'product-tv', 24));

    const found = await repository.findByProductId('product-tv');

    expect(found.map((w) => w.id)).toEqual(['warranty-1', 'warranty-3']);
  });

  test('save inserta y actualiza por id (upsert)', async () => {
    const { repository } = createRepository();
    await repository.save(warranty('warranty-1', 'product-tv'));
    const updated = warranty('warranty-1', 'product-tv', 36);
    await repository.save(updated);

    expect(await repository.findAll()).toEqual([updated]);
  });

  test('delete borra por id y no falla si no existe', async () => {
    const { repository } = createRepository();
    await repository.save(warranty('warranty-1', 'product-tv'));

    await expect(repository.delete('warranty-x')).resolves.toBeUndefined();
    await repository.delete('warranty-1');

    expect(await repository.findAll()).toEqual([]);
  });
});
