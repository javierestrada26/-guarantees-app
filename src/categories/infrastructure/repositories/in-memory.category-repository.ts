import type { Category } from '../../domain/entities/category.entity';
import type { CategoryRepository } from '../../domain/repositories/category.repository';
import type { DemoDatabase } from '../../../shared/infrastructure/demo/demo-database';

/**
 * Implementación en memoria de `CategoryRepository` (SPEC 11).
 *
 * - Respaldada por la colección `'categories'` de `DemoDatabase`: comparte
 *   estado con el resto de los adaptadores demo y se revierte junto con ellos
 *   en el `TransactionManager` en memoria.
 * - No traduce filas (guarda entidades tal cual) porque no hay capa de
 *   persistencia: el «mapper» es la identidad.
 * - `findAll` conserva el orden de inserción, igual que `SELECT *` sin
 *   `ORDER BY` en SQLite.
 */
export class InMemoryCategoryRepository implements CategoryRepository {
  private readonly database: DemoDatabase;

  constructor(database: DemoDatabase) {
    this.database = database;
  }

  async findById(id: string): Promise<Category | null> {
    return this.database.collection<Category>('categories').get(id) ?? null;
  }

  async findAll(): Promise<readonly Category[]> {
    return Array.from(this.database.collection<Category>('categories').values());
  }

  async save(category: Category): Promise<void> {
    this.database.collection<Category>('categories').set(category.id, category);
  }

  async delete(id: string): Promise<void> {
    // Igual que `DELETE WHERE id = ?`: borrar un id inexistente es un no-op.
    this.database.collection<Category>('categories').delete(id);
  }
}
