import {
  updateClaimStatus,
  type Claim,
  type ClaimStatusUpdate,
} from '../../../../src/claims/domain/entities/claim.entity';
import type { ClaimRepository } from '../../../../src/claims/domain/repositories/claim.repository';
import type { Clock } from '../../../../src/shared/domain/services/clock';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import {
  UpdateClaimStatusUseCase,
  type UpdateClaimStatusInput,
} from '../../../../src/claims/application/use-cases/update-claim-status.use-case';

/** Fecha que devuelve el doble de `Clock`. */
const TODAY = '2026-12-06';

const CLAIM_ID = 'claim-broken-chuck';

/** Reclamación abierta, como la rehidrataría el repositorio. */
function openClaim(): Claim {
  return {
    id: CLAIM_ID,
    warrantyId: 'warranty-fabricante-taladro',
    issue: 'Mandril flojo',
    status: 'open',
    ticketNumber: 'BOS-114529',
    openedAt: '2026-11-25',
    updatedAt: '2026-11-25',
  };
}

/** Reclamación resuelta, con cierre completo. */
function resolvedClaim(): Claim {
  return {
    ...openClaim(),
    status: 'resolved',
    resolvedAt: '2026-11-10',
    resolution: 'Mandril reemplazado sin costo',
    updatedAt: '2026-11-10',
  };
}

/** Reclamación rechazada. */
function rejectedClaim(): Claim {
  return {
    ...openClaim(),
    status: 'rejected',
    resolvedAt: '2026-11-20',
    updatedAt: '2026-11-20',
  };
}

/** Dobles de los dos puertos del caso de uso. */
function createDoubles(): {
  claimRepository: ClaimRepository;
  findById: jest.Mock;
  save: jest.Mock;
  today: jest.Mock;
  clock: Clock;
} {
  const findById = jest.fn();
  const save = jest.fn().mockResolvedValue(undefined);
  const claimRepository: ClaimRepository = {
    findById,
    findAll: jest.fn(),
    findByWarrantyId: jest.fn(),
    save,
    delete: jest.fn(),
  };
  const today = jest.fn().mockReturnValue(TODAY);
  const clock: Clock = { today };
  return { claimRepository, findById, save, today, clock };
}

/** Entrada estándar: identificador de la reclamación existente y cambios. */
function input(
  changes: Omit<ClaimStatusUpdate, 'updatedAt'>,
): UpdateClaimStatusInput {
  return { id: CLAIM_ID, changes };
}

describe('UpdateClaimStatusUseCase', () => {
  test('pasa la reclamación a in_progress fijando updatedAt con Clock, guarda y devuelve', async () => {
    const { claimRepository, findById, save, today, clock } = createDoubles();
    findById.mockResolvedValue(openClaim());
    const useCase = new UpdateClaimStatusUseCase({ claimRepository, clock });

    const updated = await useCase.execute(input({ status: 'in_progress' }));

    expect(today).toHaveBeenCalledTimes(1);
    const expected = updateClaimStatus(openClaim(), {
      status: 'in_progress',
      updatedAt: TODAY,
    });
    expect(updated).toEqual(expected);
    expect(updated.status).toBe('in_progress');
    expect(updated.updatedAt).toBe(TODAY);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
  });

  test('pasa la reclamación a resolved con resolvedAt y resolution del negocio', async () => {
    const { claimRepository, findById, save, clock } = createDoubles();
    findById.mockResolvedValue(openClaim());
    const useCase = new UpdateClaimStatusUseCase({ claimRepository, clock });

    const updated = await useCase.execute(
      input({
        status: 'resolved',
        resolvedAt: '2026-12-05',
        resolution: 'Mandril reemplazado sin costo',
      }),
    );

    const expected = updateClaimStatus(openClaim(), {
      status: 'resolved',
      resolvedAt: '2026-12-05',
      resolution: 'Mandril reemplazado sin costo',
      updatedAt: TODAY,
    });
    expect(updated).toEqual(expected);
    expect(updated.status).toBe('resolved');
    expect(updated.resolvedAt).toBe('2026-12-05');
    expect(updated.resolution).toBe('Mandril reemplazado sin costo');
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
  });

  test('pasa la reclamación a rejected con resolvedAt exigido al llamador', async () => {
    const { claimRepository, findById, save, clock } = createDoubles();
    findById.mockResolvedValue(openClaim());
    const useCase = new UpdateClaimStatusUseCase({ claimRepository, clock });

    const updated = await useCase.execute(
      input({ status: 'rejected', resolvedAt: '2026-12-05' }),
    );

    const expected = updateClaimStatus(openClaim(), {
      status: 'rejected',
      resolvedAt: '2026-12-05',
      updatedAt: TODAY,
    });
    expect(updated).toEqual(expected);
    expect(updated.status).toBe('rejected');
    expect(updated.resolvedAt).toBe('2026-12-05');
    expect(updated.resolution).toBeUndefined();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
  });

  test('exige resolvedAt al pasar a resolved: DomainValidationError sin guardar', async () => {
    const { claimRepository, findById, save, clock } = createDoubles();
    findById.mockResolvedValue(openClaim());
    const useCase = new UpdateClaimStatusUseCase({ claimRepository, clock });

    let thrown: unknown;
    try {
      await useCase.execute(input({ status: 'resolved' }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('resolvedAt');
    expect(save).not.toHaveBeenCalled();
  });

  test('exige resolvedAt al pasar a rejected: DomainValidationError sin guardar', async () => {
    const { claimRepository, findById, save, clock } = createDoubles();
    findById.mockResolvedValue(openClaim());
    const useCase = new UpdateClaimStatusUseCase({ claimRepository, clock });

    let thrown: unknown;
    try {
      await useCase.execute(input({ status: 'rejected' }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('resolvedAt');
    expect(save).not.toHaveBeenCalled();
  });

  test('permite reabrir una reclamación resuelta: pasar a open limpia resolvedAt y resolution', async () => {
    const { claimRepository, findById, save, clock } = createDoubles();
    findById.mockResolvedValue(resolvedClaim());
    const useCase = new UpdateClaimStatusUseCase({ claimRepository, clock });

    const updated = await useCase.execute(input({ status: 'open' }));

    const expected = updateClaimStatus(resolvedClaim(), {
      status: 'open',
      updatedAt: TODAY,
    });
    expect(updated).toEqual(expected);
    expect(updated.status).toBe('open');
    expect(updated.resolvedAt).toBeUndefined();
    expect(updated.resolution).toBeUndefined();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expected);
  });

  test('pasar a in_progress también limpia el cierre de una reclamación rechazada', async () => {
    const { claimRepository, findById, save, clock } = createDoubles();
    findById.mockResolvedValue(rejectedClaim());
    const useCase = new UpdateClaimStatusUseCase({ claimRepository, clock });

    const updated = await useCase.execute(input({ status: 'in_progress' }));

    expect(updated.status).toBe('in_progress');
    expect(updated.resolvedAt).toBeUndefined();
    expect(updated.resolution).toBeUndefined();
    expect(updated.updatedAt).toBe(TODAY);
    expect(save).toHaveBeenCalledTimes(1);
  });

  test('lanza NotFoundError y no guarda cuando la reclamación no existe', async () => {
    const { claimRepository, findById, save, clock } = createDoubles();
    findById.mockResolvedValue(null);
    const useCase = new UpdateClaimStatusUseCase({ claimRepository, clock });

    let thrown: unknown;
    try {
      await useCase.execute(input({ status: 'in_progress' }));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Claim');
    expect((thrown as NotFoundError).id).toBe(CLAIM_ID);
    expect(save).not.toHaveBeenCalled();
  });

  test('propaga sin envolver el error del repositorio al guardar', async () => {
    const { claimRepository, findById, save, clock } = createDoubles();
    findById.mockResolvedValue(openClaim());
    const failure = new Error('fallo de escritura del almacenamiento');
    save.mockRejectedValue(failure);
    const useCase = new UpdateClaimStatusUseCase({ claimRepository, clock });

    await expect(
      useCase.execute(input({ status: 'in_progress' })),
    ).rejects.toBe(failure);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
