import type { Warranty } from '../../domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../domain/repositories/warranty.repository';
import type { DemoDatabase } from '../../../shared/infrastructure/demo/demo-database';

/**
 * Implementación en memoria de `WarrantyRepository` (SPEC 11).
 *
 * Respaldada por la colección `'warranties'` de `DemoDatabase`.
 */
export class InMemoryWarrantyRepository implements WarrantyRepository {
  private readonly database: DemoDatabase;

  constructor(database: DemoDatabase) {
    this.database = database;
  }

  async findById(id: string): Promise<Warranty | null> {
    return this.database.collection<Warranty>('warranties').get(id) ?? null;
  }

  async findAll(): Promise<readonly Warranty[]> {
    return Array.from(this.database.collection<Warranty>('warranties').values());
  }

  async findByProductId(productId: string): Promise<readonly Warranty[]> {
    return (await this.findAll()).filter((warranty) => warranty.productId === productId);
  }

  async save(warranty: Warranty): Promise<void> {
    this.database.collection<Warranty>('warranties').set(warranty.id, warranty);
  }

  async delete(id: string): Promise<void> {
    this.database.collection<Warranty>('warranties').delete(id);
  }
}
