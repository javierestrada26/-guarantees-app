import type { Claim } from '../../../../src/claims/domain/entities/claim.entity';
import type { ClaimRepository } from '../../../../src/claims/domain/repositories/claim.repository';
import { GetClaimByIdUseCase } from '../../../../src/claims/application/use-cases/get-claim-by-id.use-case';

/** Reclamación válida, como la rehidrataría el repositorio. */
function existingClaim(): Claim {
  return {
    id: 'claim-broken-chuck',
    warrantyId: 'warranty-fabricante-taladro',
    issue: 'Mandril flojo',
    status: 'open',
    openedAt: '2026-11-25',
    updatedAt: '2026-11-25',
  };
}

/** Doble de `ClaimRepository`: solo importan los métodos consultados. */
function createClaimRepositoryDouble(): {
  repository: ClaimRepository;
  findById: jest.Mock;
} {
  const findById = jest.fn();
  const repository: ClaimRepository = {
    findById,
    findAll: jest.fn(),
    findByWarrantyId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findById };
}

describe('GetClaimByIdUseCase', () => {
  test('devuelve la reclamación encontrada por el repositorio', async () => {
    const { repository, findById } = createClaimRepositoryDouble();
    const claim = existingClaim();
    findById.mockResolvedValue(claim);
    const useCase = new GetClaimByIdUseCase({ claimRepository: repository });

    const found = await useCase.execute('claim-broken-chuck');

    expect(findById).toHaveBeenCalledTimes(1);
    expect(findById).toHaveBeenCalledWith('claim-broken-chuck');
    expect(found).toEqual(claim);
  });

  test('devuelve null cuando la reclamación no existe', async () => {
    const { repository, findById } = createClaimRepositoryDouble();
    findById.mockResolvedValue(null);
    const useCase = new GetClaimByIdUseCase({ claimRepository: repository });

    await expect(useCase.execute('claim-inexistente')).resolves.toBeNull();
    expect(findById).toHaveBeenCalledWith('claim-inexistente');
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findById } = createClaimRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findById.mockRejectedValue(failure);
    const useCase = new GetClaimByIdUseCase({ claimRepository: repository });

    await expect(useCase.execute('cualquier-id')).rejects.toBe(failure);
  });
});
