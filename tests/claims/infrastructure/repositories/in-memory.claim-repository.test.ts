import type { Claim } from '../../../../src/claims/domain/entities/claim.entity';
import type { ClaimRepository } from '../../../../src/claims/domain/repositories/claim.repository';
import { InMemoryClaimRepository } from '../../../../src/claims/infrastructure/repositories/in-memory.claim-repository';
import { DemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-database';

function claim(id: string, warrantyId: string): Claim {
  return {
    id,
    warrantyId,
    issue: `Incidencia ${id}`,
    status: 'open',
    openedAt: '2026-12-01',
    updatedAt: '2026-12-01',
  };
}

function createRepository(): { database: DemoDatabase; repository: ClaimRepository } {
  const database = new DemoDatabase();
  const repository: ClaimRepository = new InMemoryClaimRepository(database);
  return { database, repository };
}

describe('InMemoryClaimRepository', () => {
  test('findById devuelve la reclamación guardada y null si no existe', async () => {
    const { repository } = createRepository();
    const puerta = claim('claim-1', 'warranty-1');
    await repository.save(puerta);

    expect(await repository.findById('claim-1')).toEqual(puerta);
    expect(await repository.findById('claim-x')).toBeNull();
  });

  test('findAll conserva el orden de inserción', async () => {
    const { repository } = createRepository();
    const first = claim('claim-1', 'warranty-1');
    const second = claim('claim-2', 'warranty-2');
    await repository.save(first);
    await repository.save(second);

    expect(await repository.findAll()).toEqual([first, second]);
  });

  test('findByWarrantyId filtra por garantía exacta', async () => {
    const { repository } = createRepository();
    await repository.save(claim('claim-1', 'warranty-1'));
    await repository.save(claim('claim-2', 'warranty-2'));
    await repository.save(claim('claim-3', 'warranty-1'));

    const found = await repository.findByWarrantyId('warranty-1');

    expect(found.map((c) => c.id)).toEqual(['claim-1', 'claim-3']);
  });

  test('save inserta y actualiza por id (upsert)', async () => {
    const { repository } = createRepository();
    await repository.save(claim('claim-1', 'warranty-1'));
    const updated = { ...claim('claim-1', 'warranty-1'), status: 'resolved' as const };
    await repository.save(updated);

    expect(await repository.findAll()).toEqual([updated]);
  });

  test('delete borra por id y no falla si no existe', async () => {
    const { repository } = createRepository();
    await repository.save(claim('claim-1', 'warranty-1'));

    await expect(repository.delete('claim-x')).resolves.toBeUndefined();
    await repository.delete('claim-1');

    expect(await repository.findAll()).toEqual([]);
  });
});
