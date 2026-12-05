import type { Warranty } from "../entities/warranty.entity";

export interface WarrantyRepository {
  findById(id: string): Promise<Warranty | null>;
  findAll(): Promise<readonly Warranty[]>;
  findByProductId(productId: string): Promise<readonly Warranty[]>;
  save(warranty: Warranty): Promise<void>;
  delete(id: string): Promise<void>;
}
