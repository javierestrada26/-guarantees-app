import type { Product } from '../../domain/entities/product.entity';
import type { ProductRepository } from '../../domain/repositories/product.repository';
import type { DemoDatabase } from '../../../shared/infrastructure/demo/demo-database';

/**
 * Implementación en memoria de `ProductRepository` (SPEC 11).
 *
 * Respaldada por la colección `'products'` de `DemoDatabase`; comparte
 * estado con los demás adaptadores demo y se revierte junto con ellos.
 */
export class InMemoryProductRepository implements ProductRepository {
  private readonly database: DemoDatabase;

  constructor(database: DemoDatabase) {
    this.database = database;
  }

  async findById(id: string): Promise<Product | null> {
    return this.database.collection<Product>('products').get(id) ?? null;
  }

  async findAll(): Promise<readonly Product[]> {
    return Array.from(this.database.collection<Product>('products').values());
  }

  async findByCategoryId(categoryId: string): Promise<readonly Product[]> {
    return (await this.findAll()).filter((product) => product.categoryId === categoryId);
  }

  async findByStoreId(storeId: string): Promise<readonly Product[]> {
    return (await this.findAll()).filter((product) => product.storeId === storeId);
  }

  async save(product: Product): Promise<void> {
    this.database.collection<Product>('products').set(product.id, product);
  }

  async delete(id: string): Promise<void> {
    this.database.collection<Product>('products').delete(id);
  }
}
