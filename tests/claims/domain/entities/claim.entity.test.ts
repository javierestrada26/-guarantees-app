import {
  openClaim,
  updateClaimStatus,
  type Claim,
  type ClaimInput,
} from '../../../../src/claims/domain/entities/claim.entity';
import {
  createWarranty,
  type Warranty,
} from '../../../../src/warranties/domain/entities/warranty.entity';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

const PURCHASE_DATE = '2026-11-15';
const EXPIRING_THRESHOLD_DAYS = 30;

/** Garantía asociada: fin '2027-11-15' (inicio + 12 meses). */
function validWarranty(): Warranty {
  return createWarranty(
    {
      id: 'warranty-1',
      productId: 'product-1',
      type: 'manufacturer',
      provider: 'Bosch México',
      startDate: '2026-11-15',
      durationMonths: 12,
      isArchived: false,
      createdAt: '2026-11-16',
      updatedAt: '2026-11-16',
    },
    PURCHASE_DATE,
  );
}

/** Datos base válidos para abrir la reclamación. */
function validClaimInput(): ClaimInput {
  return {
    id: 'claim-1',
    warrantyId: 'warranty-1',
    issue: 'No enciende tras tres cargas',
    ticketNumber: 'TKT-4521',
    openedAt: '2026-12-01',
    updatedAt: '2026-12-01',
  };
}

/** Reclamación abierta sobre la garantía vigente (estado inicial). */
function openedClaim(): Claim {
  return openClaim(validClaimInput(), validWarranty(), EXPIRING_THRESHOLD_DAYS);
}

/**
 * Verifica que `build` lanza un `DomainValidationError` con el `field`
 * esperado. Falla de forma clara si no se lanza nada o el campo no coincide.
 */
function expectDomainValidation(field: string, build: () => unknown): void {
  let thrown: unknown;
  let didThrow = false;
  try {
    build();
  } catch (error) {
    didThrow = true;
    thrown = error;
  }

  if (!didThrow) {
    throw new Error(`Se esperaba DomainValidationError con field='${field}'.`);
  }

  expect(thrown).toBeInstanceOf(DomainValidationError);
  expect((thrown as DomainValidationError).field).toBe(field);
}

describe('openClaim', () => {
  test('abre una reclamación sobre una garantía activa naciendo como open', () => {
    const claim = openClaim(
      validClaimInput(),
      validWarranty(),
      EXPIRING_THRESHOLD_DAYS,
    );

    expect(claim.status).toBe('open');
    expect(claim.resolvedAt).toBeUndefined();
    expect(claim.resolution).toBeUndefined();
    expect(claim.id).toBe('claim-1');
    expect(claim.warrantyId).toBe('warranty-1');
    expect(claim.issue).toBe('No enciende tras tres cargas');
    expect(claim.ticketNumber).toBe('TKT-4521');
    expect(claim.openedAt).toBe('2026-12-01');
    expect(claim.updatedAt).toBe('2026-12-01');
  });

  test('permite abrir sobre una garantía expiring (aún vigente)', () => {
    const input = { ...validClaimInput(), openedAt: '2027-10-20' };

    expect(() =>
      openClaim(input, validWarranty(), EXPIRING_THRESHOLD_DAYS),
    ).not.toThrow();
  });

  test('permite abrir el propio día de fin de la garantía', () => {
    const input = { ...validClaimInput(), openedAt: '2027-11-15' };

    const claim = openClaim(
      input,
      validWarranty(),
      EXPIRING_THRESHOLD_DAYS,
    );

    expect(claim.status).toBe('open');
  });

  test.each(['2027-11-16', '2028-01-01'])(
    "lanza DomainValidationError si la garantía está expirada en '%p'",
    (openedAt) => {
      expectDomainValidation('warrantyId', () =>
        openClaim(
          { ...validClaimInput(), openedAt },
          validWarranty(),
          EXPIRING_THRESHOLD_DAYS,
        ),
      );
    },
  );

  test.each(['', '2026-13-01', '2026-02-30'])(
    "lanza DomainValidationError si 'openedAt' es '%p'",
    (openedAt) => {
      expectDomainValidation('openedAt', () =>
        openClaim(
          { ...validClaimInput(), openedAt },
          validWarranty(),
          EXPIRING_THRESHOLD_DAYS,
        ),
      );
    },
  );

  test('recorta issue y normaliza ticketNumber', () => {
    const claim = openClaim(
      {
        ...validClaimInput(),
        issue: '  No enciende tras tres cargas  ',
        ticketNumber: '   ',
      },
      validWarranty(),
      EXPIRING_THRESHOLD_DAYS,
    );

    expect(claim.issue).toBe('No enciende tras tres cargas');
    expect(claim.ticketNumber).toBeUndefined();
  });
});

describe('updateClaimStatus', () => {
  test("pasa a in_progress limpiando los campos de cierre", () => {
    const updated = updateClaimStatus(openedClaim(), {
      status: 'in_progress',
      updatedAt: '2026-12-05',
    });

    expect(updated.status).toBe('in_progress');
    expect(updated.resolvedAt).toBeUndefined();
    expect(updated.resolution).toBeUndefined();
    expect(updated.updatedAt).toBe('2026-12-05');
  });

  test("pasa a resolved fijando resolvedAt y resolution conservando el resto", () => {
    const updated = updateClaimStatus(openedClaim(), {
      status: 'resolved',
      resolvedAt: '2026-12-10',
      resolution: 'Reparado sin coste',
      updatedAt: '2026-12-10',
    });

    expect(updated.status).toBe('resolved');
    expect(updated.resolvedAt).toBe('2026-12-10');
    expect(updated.resolution).toBe('Reparado sin coste');
    expect(updated.id).toBe('claim-1');
    expect(updated.warrantyId).toBe('warranty-1');
    expect(updated.issue).toBe('No enciende tras tres cargas');
    expect(updated.ticketNumber).toBe('TKT-4521');
    expect(updated.openedAt).toBe('2026-12-01');
  });

  test("pasa a rejected fijando resolvedAt aunque no haya resolution", () => {
    const updated = updateClaimStatus(openedClaim(), {
      status: 'rejected',
      resolvedAt: '2026-12-10',
      updatedAt: '2026-12-10',
    });

    expect(updated.status).toBe('rejected');
    expect(updated.resolvedAt).toBe('2026-12-10');
    expect(updated.resolution).toBeUndefined();
  });

  test('al volver de resolved a in_progress limpia la resolución', () => {
    const resolved = updateClaimStatus(openedClaim(), {
      status: 'resolved',
      resolvedAt: '2026-12-10',
      resolution: 'Reparado sin coste',
      updatedAt: '2026-12-10',
    });
    const reopened = updateClaimStatus(resolved, {
      status: 'in_progress',
      updatedAt: '2026-12-15',
    });

    expect(reopened.status).toBe('in_progress');
    expect(reopened.resolvedAt).toBeUndefined();
    expect(reopened.resolution).toBeUndefined();
    expect(reopened.updatedAt).toBe('2026-12-15');
  });

  test.each(['resolved', 'rejected'] as const)(
    "exige resolvedAt para el estado final '%p'",
    (status) => {
      expectDomainValidation('resolvedAt', () =>
        updateClaimStatus(openedClaim(), {
          status,
          updatedAt: '2026-12-10',
        }),
      );
    },
  );

  test("lanza DomainValidationError si 'resolvedAt' no es una fecha válida", () => {
    expectDomainValidation('resolvedAt', () =>
      updateClaimStatus(openedClaim(), {
        status: 'resolved',
        resolvedAt: '2026-02-30',
        updatedAt: '2026-12-10',
      }),
    );
  });

  test.each([
    ['  Reparado sin coste  ', 'Reparado sin coste'],
    ['', undefined],
    ['   ', undefined],
  ] as const)("con la resolución '%p' queda como %p", (resolution, expected) => {
    const updated = updateClaimStatus(openedClaim(), {
      status: 'resolved',
      resolvedAt: '2026-12-10',
      resolution,
      updatedAt: '2026-12-10',
    });

    expect(updated.resolution).toBe(expected);
  });

  test('no muta la reclamación original', () => {
    const original = openedClaim();
    const updated = updateClaimStatus(original, {
      status: 'resolved',
      resolvedAt: '2026-12-10',
      resolution: '  Reparado sin coste  ',
      updatedAt: '2026-12-10',
    });

    expect(updated).not.toBe(original);
    expect(original.status).toBe('open');
    expect(original.resolvedAt).toBeUndefined();
    expect(original.resolution).toBeUndefined();
    expect(original.updatedAt).toBe('2026-12-01');
  });
});
