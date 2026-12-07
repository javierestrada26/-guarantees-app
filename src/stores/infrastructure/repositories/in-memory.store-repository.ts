import type { Store } from '../../domain/entities/store.entity';
import type { StoreRepository } from '../../domain/repositories/store.repository';
import type { DemoDatabase } from '../../../shared/infrastructure/demo/demo-database';

/**
 * Implementación en memoria de `StoreRepository` (SPEC 11).
 *
 * Respaldada por la colección `'stores'` de `DemoDatabase`; misma semántica
 * que `InMemoryCategoryRepository` (upsert por id, borrado sin fallos y
 * orden de inserción en `findAll`).
 */
export class InMemoryStoreRepository implements StoreRepository {
  private readonly database: DemoDatabase;

  constructor(database: DemoDatabase) {
    this.database = database;
  }

  async findById(id: string): Promise<Store | null> {
    return this.database.collection<Store>('stores').get(id) ?? null;
  }

  async findAll(): Promise<readonly Store[]> {
    return Array.from(this.database.collection<Store>('stores').values());
  }

  async save(store: Store): Promise<void> {
    this.database.collection<Store>('stores').set(store.id, store);
  }

  async delete(id: string): Promise<void> {
    this.database.collection<Store>('stores').delete(id);
  }
}
