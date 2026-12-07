import type { Claim } from '../../../../src/claims/domain/entities/claim.entity';
import type { ClaimRepository } from '../../../../src/claims/domain/repositories/claim.repository';
import { ListClaimsByWarrantyUseCase } from '../../../../src/claims/application/use-cases/list-claims-by-warranty.use-case';

/** Reclamación de la garantía consultada. */
function warrantyClaim(): Claim {
  return {
    id: 'claim-broken-chuck',
    warrantyId: 'warranty-fabricante-taladro',
    issue: 'Mandril flojo',
    status: 'open',
    openedAt: '2026-11-25',
    updatedAt: '2026-11-25',
  };
}

/** Doble de `ClaimRepository`: solo importa el método consultado. */
function createClaimRepositoryDouble(): {
  repository: ClaimRepository;
  findByWarrantyId: jest.Mock;
} {
  const findByWarrantyId = jest.fn();
  const repository: ClaimRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByWarrantyId,
    save: jest.fn(),
    delete: jest.fn(),
  };
  return { repository, findByWarrantyId };
}

describe('ListClaimsByWarrantyUseCase', () => {
  test('devuelve las reclamaciones de la garantía directamente del repositorio', async () => {
    const { repository, findByWarrantyId } = createClaimRepositoryDouble();
    const claims = [warrantyClaim()];
    findByWarrantyId.mockResolvedValue(claims);
    const useCase = new ListClaimsByWarrantyUseCase({ claimRepository: repository });

    const result = await useCase.execute('warranty-fabricante-taladro');

    expect(findByWarrantyId).toHaveBeenCalledTimes(1);
    expect(findByWarrantyId).toHaveBeenCalledWith(
      'warranty-fabricante-taladro',
    );
    expect(result).toEqual(claims);
  });

  test('devuelve el array vacío sin comprobar si la garantía existe', async () => {
    const { repository, findByWarrantyId } = createClaimRepositoryDouble();
    findByWarrantyId.mockResolvedValue([]);
    const useCase = new ListClaimsByWarrantyUseCase({ claimRepository: repository });

    await expect(useCase.execute('warranty-inexistente')).resolves.toEqual(
      [],
    );
    expect(findByWarrantyId).toHaveBeenCalledWith('warranty-inexistente');
  });

  test('propaga sin envolver el error del repositorio', async () => {
    const { repository, findByWarrantyId } = createClaimRepositoryDouble();
    const failure = new Error('fallo de lectura del almacenamiento');
    findByWarrantyId.mockRejectedValue(failure);
    const useCase = new ListClaimsByWarrantyUseCase({ claimRepository: repository });

    await expect(useCase.execute('cualquier-id')).rejects.toBe(failure);
  });
});
