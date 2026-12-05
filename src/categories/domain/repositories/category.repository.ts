import type { Category } from "../entities/category.entity";

export interface CategoryRepository {
  findById(id: string): Promise<Category | null>;
  findAll(): Promise<readonly Category[]>;
  save(category: Category): Promise<void>;
  delete(id: string): Promise<void>;
}
