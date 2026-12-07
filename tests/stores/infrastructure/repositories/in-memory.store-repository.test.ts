import { createStore, type Store } from '../../../../src/stores/domain/entities/store.entity';
import type { StoreRepository } from '../../../../src/stores/domain/repositories/store.repository';
import { InMemoryStoreRepository } from '../../../../src/stores/infrastructure/repositories/in-memory.store-repository';
import { DemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-database';

function store(id: string, name: string): Store {
  return createStore({ id, name, createdAt: '2026-12-01' });
}

function createRepository(): { database: DemoDatabase; repository: StoreRepository } {
  const database = new DemoDatabase();
  const repository: StoreRepository = new InMemoryStoreRepository(database);
  return { database, repository };
}

describe('InMemoryStoreRepository', () => {
  test('findById devuelve la tienda guardada y null si no existe', async () => {
    const { repository } = createRepository();
    const falabella = store('store-falabella', 'Falabella');
    await repository.save(falabella);

    expect(await repository.findById('store-falabella')).toEqual(falabella);
    expect(await repository.findById('store-x')).toBeNull();
  });

  test('findAll conserva el orden de inserción', async () => {
    const { repository } = createRepository();
    const first = store('store-falabella', 'Falabella');
    const second = store('store-paris', 'Paris');
    await repository.save(first);
    await repository.save(second);

    expect(await repository.findAll()).toEqual([first, second]);
  });

  test('save inserta y actualiza por id (upsert)', async () => {
    const { repository } = createRepository();
    await repository.save(store('store-falabella', 'Falabella'));
    const renamed = store('store-falabella', 'Falabella.cl');
    await repository.save(renamed);

    expect(await repository.findAll()).toEqual([renamed]);
  });

  test('delete borra por id y no falla si no existe', async () => {
    const { repository } = createRepository();
    await repository.save(store('store-falabella', 'Falabella'));

    await expect(repository.delete('store-x')).resolves.toBeUndefined();
    await repository.delete('store-falabella');

    expect(await repository.findAll()).toEqual([]);
  });
});
