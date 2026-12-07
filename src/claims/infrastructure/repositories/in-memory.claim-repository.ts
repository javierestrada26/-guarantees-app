import type { Claim } from '../../domain/entities/claim.entity';
import type { ClaimRepository } from '../../domain/repositories/claim.repository';
import type { DemoDatabase } from '../../../shared/infrastructure/demo/demo-database';

/**
 * Implementación en memoria de `ClaimRepository` (SPEC 11).
 *
 * Respaldada por la colección `'claims'` de `DemoDatabase`. El seed demo no
 * siembra reclamaciones, pero el contrato completo queda operativo para las
 * mutaciones del usuario.
 */
export class InMemoryClaimRepository implements ClaimRepository {
  private readonly database: DemoDatabase;

  constructor(database: DemoDatabase) {
    this.database = database;
  }

  async findById(id: string): Promise<Claim | null> {
    return this.database.collection<Claim>('claims').get(id) ?? null;
  }

  async findAll(): Promise<readonly Claim[]> {
    return Array.from(this.database.collection<Claim>('claims').values());
  }

  async findByWarrantyId(warrantyId: string): Promise<readonly Claim[]> {
    return (await this.findAll()).filter((claim) => claim.warrantyId === warrantyId);
  }

  async save(claim: Claim): Promise<void> {
    this.database.collection<Claim>('claims').set(claim.id, claim);
  }

  async delete(id: string): Promise<void> {
    this.database.collection<Claim>('claims').delete(id);
  }
}
