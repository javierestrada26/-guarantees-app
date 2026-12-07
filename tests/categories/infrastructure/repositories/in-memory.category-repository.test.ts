import { createCategory, type Category } from '../../../../src/categories/domain/entities/category.entity';
import type { CategoryRepository } from '../../../../src/categories/domain/repositories/category.repository';
import { InMemoryCategoryRepository } from '../../../../src/categories/infrastructure/repositories/in-memory.category-repository';
import { DemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-database';

function category(id: string, name: string): Category {
  return createCategory({
    id,
    name,
    icon: 'shippingbox',
    color: '#8E8E93',
    defaultWarrantyMonths: 12,
    isSystem: false,
    createdAt: '2026-12-01',
  });
}

/** La anotación con el contrato verifica en compilación que lo implementa. */
function createRepository(): { database: DemoDatabase; repository: CategoryRepository } {
  const database = new DemoDatabase();
  const repository: CategoryRepository = new InMemoryCategoryRepository(database);
  return { database, repository };
}

describe('InMemoryCategoryRepository', () => {
  test('findById devuelve la categoría guardada y null si no existe', async () => {
    const { database, repository } = createRepository();
    const seed = category('category-a', 'Tecnología');
    database.collection<Category>('categories').set(seed.id, seed);

    expect(await repository.findById('category-a')).toEqual(seed);
    expect(await repository.findById('category-x')).toBeNull();
  });

  test('findAll conserva el orden de inserción', async () => {
    const { repository } = createRepository();
    const first = category('category-a', 'Tecnología');
    const second = category('category-b', 'Hogar');
    await repository.save(first);
    await repository.save(second);

    expect(await repository.findAll()).toEqual([first, second]);
  });

  test('save inserta y actualiza por id (upsert)', async () => {
    const { repository } = createRepository();
    await repository.save(category('category-a', 'Tecnología'));
    const updated = category('category-a', 'Tecnología y gadgets');
    await repository.save(updated);

    expect(await repository.findAll()).toEqual([updated]);
    expect(await repository.findById('category-a')).toEqual(updated);
  });

  test('delete borra por id y no falla si no existe', async () => {
    const { repository } = createRepository();
    await repository.save(category('category-a', 'Tecnología'));

    await expect(repository.delete('category-x')).resolves.toBeUndefined();
    await repository.delete('category-a');

    expect(await repository.findById('category-a')).toBeNull();
    expect(await repository.findAll()).toEqual([]);
  });
});
