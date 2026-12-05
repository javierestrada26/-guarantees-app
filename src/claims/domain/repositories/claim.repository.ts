import type { Claim } from "../entities/claim.entity";

export interface ClaimRepository {
  findById(id: string): Promise<Claim | null>;
  findAll(): Promise<readonly Claim[]>;
  findByWarrantyId(warrantyId: string): Promise<readonly Claim[]>;
  save(claim: Claim): Promise<void>;
  delete(id: string): Promise<void>;
}
