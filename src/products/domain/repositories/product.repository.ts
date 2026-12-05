import type { Product } from "../entities/product.entity";

export interface ProductRepository {
  findById(id: string): Promise<Product | null>;
  findAll(): Promise<readonly Product[]>;
  findByCategoryId(categoryId: string): Promise<readonly Product[]>;
  findByStoreId(storeId: string): Promise<readonly Product[]>;
  save(product: Product): Promise<void>;
  delete(id: string): Promise<void>;
}
