import type { Claim } from '../../../../src/claims/domain/entities/claim.entity';
import type { ClaimRepository } from '../../../../src/claims/domain/repositories/claim.repository';
import { ListClaimsUseCase } from '../../../../src/claims/application/use-cases/list-claims.use-case';

/** Reclamación abierta. */
function openClaim(): Claim {
  return {
    id: 'claim-broken-chuck',
    warrantyId: 'warranty-fabricante-taladro',
    issue: 'Mandril flojo',
    status: 'open',
    openedAt: '2026-11-25',
    updatedAt: '2026-11-25',
  };
}

/** Reclamación en curso, con ticket asignado. */
function inProgressClaim(): Claim {
  return {
    id: 'claim-ticket-loose',
    warrantyId: 'warranty-fabricante-taladro',
    issue: 'Cable suelto',
    status: 'in_progress',
    ticketNumber: 'BOS-114529',
    openedAt: '2026-11-28',
    updatedAt: '2026-12-01',
  };
}

/** Reclamación resuelta de otra garantía, con cierre completo. */
function resolvedClaim(): Claim {
  return {
    id: 'claim-door-hinge',
    warrantyId: 'warranty-tienda-refri',
    issue: 'Bisagra de puerta rota',
    status: 'resolved',
    openedAt: '2026-10-02',
    resolvedAt: '2026-11-10',
    resolution: 'Puerta reemplazada sin costo',
    updatedAt: '2026-11-10',
  };
}

/** Doble de `ClaimRepository`: solo importa el método consultado. */
function createClaimRepositoryDouble(): {
  repository: ClaimRepository;
  findAll: jest.Mock;
} {
  const findAll = jest.fn();
  const repository: ClaimRepository = {
    findById: jest.fn(),
    findAll,
    findByWarrantyId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findAll };
}

describe('ListClaimsUseCase', () => {
  test('devuelve todas las reclamaciones directamente del repositorio', async () => {
    const { repository, findAll } = createClaimRepositoryDouble();
    const claims = [openClaim(), inProgressClaim(), resolvedClaim()];
    findAll.mockResolvedValue(claims);
    const useCase = new ListClaimsUseCase({ claimRepository: repository });

    const result = await useCase.execute();

    expect(findAll).toHaveBeenCalledTimes(1);
    expect(result).toEqual(claims);
  });

  test('devuelve el array vacío cuando no hay reclamaciones', async () => {
    const { repository, findAll } = createClaimRepositoryDouble();
    findAll.mockResolvedValue([]);
    const useCase = new ListClaimsUseCase({ claimRepository: repository });

    await expect(useCase.execute()).resolves.toEqual([]);
    expect(findAll).toHaveBeenCalledTimes(1);
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findAll } = createClaimRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findAll.mockRejectedValue(failure);
    const useCase = new ListClaimsUseCase({ claimRepository: repository });

    await expect(useCase.execute()).rejects.toBe(failure);
  });
});
