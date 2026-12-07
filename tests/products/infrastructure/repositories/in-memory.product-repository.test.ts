import {
  createProduct,
  type Product,
} from '../../../../src/products/domain/entities/product.entity';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import { InMemoryProductRepository } from '../../../../src/products/infrastructure/repositories/in-memory.product-repository';
import { DemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-database';

function product(id: string, overrides: Partial<Product> = {}): Product {
  return createProduct({
    id,
    name: `Producto ${id}`,
    categoryId: 'category-tec',
    storeId: 'store-paris',
    purchaseDate: '2026-11-15',
    createdAt: '2026-11-15',
    updatedAt: '2026-11-15',
    ...overrides,
  });
}

function createRepository(): { database: DemoDatabase; repository: ProductRepository } {
  const database = new DemoDatabase();
  const repository: ProductRepository = new InMemoryProductRepository(database);
  return { database, repository };
}

describe('InMemoryProductRepository', () => {
  test('findById devuelve el producto guardado y null si no existe', async () => {
    const { repository } = createRepository();
    const tv = product('product-tv');
    await repository.save(tv);

    expect(await repository.findById('product-tv')).toEqual(tv);
    expect(await repository.findById('product-x')).toBeNull();
  });

  test('findAll conserva el orden de inserción', async () => {
    const { repository } = createRepository();
    const first = product('product-tv');
    const second = product('product-horno');
    await repository.save(first);
    await repository.save(second);

    expect(await repository.findAll()).toEqual([first, second]);
  });

  test('findByCategoryId filtra por categoría exacta', async () => {
    const { repository } = createRepository();
    await repository.save(product('product-tv', { categoryId: 'category-tec' }));
    await repository.save(product('product-horno', { categoryId: 'category-hogar' }));

    const found = await repository.findByCategoryId('category-tec');

    expect(found.map((p) => p.id)).toEqual(['product-tv']);
  });

  test('findByStoreId filtra por tienda exacta', async () => {
    const { repository } = createRepository();
    await repository.save(product('product-tv', { storeId: 'store-paris' }));
    await repository.save(product('product-horno', { storeId: 'store-ripley' }));

    const found = await repository.findByStoreId('store-paris');

    expect(found.map((p) => p.id)).toEqual(['product-tv']);
  });

  test('save inserta y actualiza por id (upsert)', async () => {
    const { repository } = createRepository();
    await repository.save(product('product-tv'));
    const updated = product('product-tv', { name: 'Televisor renovado' });
    await repository.save(updated);

    expect(await repository.findAll()).toEqual([updated]);
  });

  test('delete borra por id y no falla si no existe', async () => {
    const { repository } = createRepository();
    await repository.save(product('product-tv'));

    await expect(repository.delete('product-x')).resolves.toBeUndefined();
    await repository.delete('product-tv');

    expect(await repository.findAll()).toEqual([]);
  });
});
