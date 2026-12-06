import { type Claim } from '../../../../src/claims/domain/entities/claim.entity';
import {
  toClaim,
  toClaimRow,
  type ClaimQueryRow,
  type ClaimRow,
} from '../../../../src/claims/infrastructure/mappers/claim.mapper';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/**
 * Contexto de la garantía unida que acompañan a toda fila de `claims`:
 * columnas `warranty_*` más la fecha de compra del producto. La garantía
 * termina el '2027-11-20', muy posterior a la apertura de la
 * reclamación.
 */
function joinedWarrantyContext() {
  return {
    product_purchase_date: '2026-11-15',
    warranty_product_id: 'product-1',
    warranty_type: 'manufacturer' as const,
    warranty_provider: 'LG',
    warranty_start_date: '2026-11-20',
    warranty_duration_months: 12,
    warranty_end_date: '2027-11-20',
    warranty_policy_number: 'POL-001',
    warranty_coverage: 'Piezas y mano de obra',
    warranty_contact_phone: '+52 55 1234 5678',
    warranty_contact_email: 'garantias@lg.com',
    warranty_is_archived: 0 as const,
    warranty_created_at: '2026-11-21',
    warranty_updated_at: '2026-11-21',
  };
}

/** Columnas propias de una reclamación abierta con ticket. */
function openClaimRow(): ClaimRow {
  return {
    id: 'claim-1',
    warranty_id: 'warranty-1',
    issue: 'La pantalla no enciende',
    status: 'open',
    ticket_number: 'TKT-001',
    opened_at: '2026-12-01',
    resolved_at: null,
    resolution: null,
    updated_at: '2026-12-01',
  };
}

/** Fila de lectura: la fila anterior más el contexto de la garantía unida. */
function openQueryRow(): ClaimQueryRow {
  return { ...openClaimRow(), ...joinedWarrantyContext() };
}

function inProgressClaimRow(): ClaimRow {
  return { ...openClaimRow(), status: 'in_progress', updated_at: '2026-12-05' };
}

function inProgressQueryRow(): ClaimQueryRow {
  return { ...inProgressClaimRow(), ...joinedWarrantyContext() };
}

function resolvedClaimRow(): ClaimRow {
  return {
    ...openClaimRow(),
    status: 'resolved',
    resolved_at: '2026-12-10',
    resolution: 'Reparado sin coste',
    updated_at: '2026-12-11',
  };
}

function resolvedQueryRow(): ClaimQueryRow {
  return { ...resolvedClaimRow(), ...joinedWarrantyContext() };
}

function rejectedClaimRow(): ClaimRow {
  return {
    ...openClaimRow(),
    status: 'rejected',
    resolved_at: '2026-12-10',
    resolution: 'Fuera de cobertura',
    updated_at: '2026-12-11',
  };
}

function rejectedQueryRow(): ClaimQueryRow {
  return { ...rejectedClaimRow(), ...joinedWarrantyContext() };
}

/** Reclamación de dominio equivalente a `openQueryRow()`. */
const openClaimEntity: Claim = {
  id: 'claim-1',
  warrantyId: 'warranty-1',
  issue: 'La pantalla no enciende',
  status: 'open',
  ticketNumber: 'TKT-001',
  openedAt: '2026-12-01',
  updatedAt: '2026-12-01',
};

describe('toClaim', () => {
  test.each([
    ['open', openQueryRow(), openClaimEntity],
    [
      'in_progress',
      inProgressQueryRow(),
      { ...openClaimEntity, status: 'in_progress', updatedAt: '2026-12-05' },
    ],
    [
      'resolved',
      resolvedQueryRow(),
      {
        ...openClaimEntity,
        status: 'resolved',
        resolvedAt: '2026-12-10',
        resolution: 'Reparado sin coste',
        updatedAt: '2026-12-11',
      },
    ],
    [
      'rejected',
      rejectedQueryRow(),
      {
        ...openClaimEntity,
        status: 'rejected',
        resolvedAt: '2026-12-10',
        resolution: 'Fuera de cobertura',
        updatedAt: '2026-12-11',
      },
    ],
  ] as Array<[string, ClaimQueryRow, Claim]>)(
    'rehidrata una reclamación en estado %s mediante openClaim y updateClaimStatus',
    (_status, row, expected) => {
      expect(toClaim(row)).toEqual(expected);
    },
  );

  test('exige resolvedAt al rehidratar una reclamación resuelta', () => {
    // Fila corrupta: el CHECK de la tabla ya la impide, pero la
    // rehidratación se protege igualmente.
    const row: ClaimQueryRow = { ...resolvedQueryRow(), resolved_at: null };

    let thrown: unknown;
    let didThrow = false;
    try {
      toClaim(row);
    } catch (error) {
      didThrow = true;
      thrown = error;
    }

    if (!didThrow) {
      throw new Error("Se esperaba DomainValidationError con field='resolvedAt'.");
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('resolvedAt');
  });

  test('trata como corrupta una reclamación histórica sobre una garantía expirada', () => {
    const row: ClaimQueryRow = { ...openQueryRow(), opened_at: '2028-01-01' };

    let thrown: unknown;
    let didThrow = false;
    try {
      toClaim(row);
    } catch (error) {
      didThrow = true;
      thrown = error;
    }

    if (!didThrow) {
      throw new Error("Se esperaba DomainValidationError con field='warrantyId'.");
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('warrantyId');
  });

  test('abre aunque la garantía venza el mismo día (umbral 0 solo distingue active/expiring)', () => {
    // La garantía recalculada termina el '2026-11-25', el mismo día de la
    // apertura: con umbral 0 es 'expiring', no 'expired', y `openClaim`
    // la permite.
    const row: ClaimQueryRow = {
      ...openQueryRow(),
      opened_at: '2026-11-25',
      product_purchase_date: '2026-10-20',
      warranty_start_date: '2026-10-25',
      warranty_duration_months: 1,
      warranty_end_date: '2026-11-25',
    };

    expect(toClaim(row).status).toBe('open');
  });

  test('limpia los campos de cierre en los estados abiertos aunque la fila los traiga', () => {
    // Fila corrupta frente al CHECK de la tabla: la rehidratación pasa
    // por `updateClaimStatus`, que restaura la invariante de cierre.
    const row: ClaimQueryRow = {
      ...openQueryRow(),
      resolved_at: '2026-12-10',
      resolution: 'Reparado sin coste',
    };

    const claim = toClaim(row);

    expect(claim.status).toBe('open');
    expect(claim.resolvedAt).toBeUndefined();
    expect(claim.resolution).toBeUndefined();
  });

  test('convierte ticket_number NULL en undefined', () => {
    const row: ClaimQueryRow = { ...openQueryRow(), ticket_number: null };

    const claim = toClaim(row);

    expect(claim.ticketNumber).toBeUndefined();
  });
});

describe('toClaimRow', () => {
  test('convierte una reclamación abierta con los campos de cierre a NULL', () => {
    expect(toClaimRow(openClaimEntity)).toEqual({
      id: 'claim-1',
      warranty_id: 'warranty-1',
      issue: 'La pantalla no enciende',
      status: 'open',
      ticket_number: 'TKT-001',
      opened_at: '2026-12-01',
      resolved_at: null,
      resolution: null,
      updated_at: '2026-12-01',
    });
  });

  test('convierte una reclamación resuelta con su cierre informado', () => {
    const row = toClaimRow({
      ...openClaimEntity,
      status: 'resolved',
      resolvedAt: '2026-12-10',
      resolution: 'Reparado sin coste',
      updatedAt: '2026-12-11',
    });

    expect(row.status).toBe('resolved');
    expect(row.resolved_at).toBe('2026-12-10');
    expect(row.resolution).toBe('Reparado sin coste');
    expect(row.updated_at).toBe('2026-12-11');
  });

  test('convierte el ticketNumber ausente en NULL', () => {
    const row = toClaimRow({ ...openClaimEntity, ticketNumber: undefined });

    expect(row.ticket_number).toBeNull();
  });
});

describe('recorrido bidireccional', () => {
  test.each([
    ['abierta', openClaimRow(), openQueryRow()],
    ['en curso', inProgressClaimRow(), inProgressQueryRow()],
    ['resuelta', resolvedClaimRow(), resolvedQueryRow()],
    ['rechazada', rejectedClaimRow(), rejectedQueryRow()],
  ] as Array<[string, ClaimRow, ClaimQueryRow]>)(
    'conserva la fila original en fila → reclamación → fila (%s)',
    (_kind, claimRow, queryRow) => {
      // `toClaimRow` devuelve las columnas propias de `claims`: el
      // contexto unido (`warranty_*` y `product_purchase_date`) no
      // pertenece a la fila de persistencia.
      expect(toClaimRow(toClaim(queryRow))).toEqual(claimRow);
    },
  );

  test.each([
    ['abierta', openClaimEntity],
    [
      'resuelta',
      {
        ...openClaimEntity,
        status: 'resolved',
        resolvedAt: '2026-12-10',
        resolution: 'Reparado sin coste',
        updatedAt: '2026-12-11',
      } as Claim,
    ],
  ] as Array<[string, Claim]>)(
    'conserva la reclamación original en reclamación → fila → reclamación (%s)',
    (_kind, claim) => {
      expect(toClaim({ ...toClaimRow(claim), ...joinedWarrantyContext() })).toEqual(claim);
    },
  );
});
