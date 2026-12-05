import { type Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import {
  toWarranty,
  toWarrantyRow,
  type WarrantyQueryRow,
  type WarrantyRow,
} from '../../../../src/warranties/infrastructure/mappers/warranty.mapper';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/** Fila completa con todos los opcionales informados. */
function fullRow(): WarrantyRow {
  return {
    id: 'warranty-1',
    product_id: 'product-1',
    type: 'manufacturer',
    provider: 'LG',
    start_date: '2026-11-20',
    duration_months: 12,
    end_date: '2027-11-20',
    policy_number: 'POL-001',
    coverage: 'Piezas y mano de obra',
    contact_phone: '+52 55 1234 5678',
    contact_email: 'garantias@lg.com',
    is_archived: 0,
    created_at: '2026-11-21',
    updated_at: '2026-11-21',
  };
}

/** Fila de lectura: la fila anterior más la fecha de compra unida. */
function fullQueryRow(): WarrantyQueryRow {
  return { ...fullRow(), product_purchase_date: '2026-11-15' };
}

/** Fila archivada y con todos los opcionales a `NULL`. */
function minimalRow(): WarrantyRow {
  return {
    id: 'warranty-2',
    product_id: 'product-2',
    type: 'store',
    provider: 'Amazon',
    start_date: '2026-11-20',
    duration_months: 6,
    end_date: '2027-05-20',
    policy_number: null,
    coverage: null,
    contact_phone: null,
    contact_email: null,
    is_archived: 1,
    created_at: '2026-11-22',
    updated_at: '2026-11-23',
  };
}

/** Fila de lectura de la fila mínima (la garantía empieza el día de compra). */
function minimalQueryRow(): WarrantyQueryRow {
  return { ...minimalRow(), product_purchase_date: '2026-11-20' };
}

/** Garantía de dominio equivalente a `fullRow()`. */
const fullWarranty: Warranty = {
  id: 'warranty-1',
  productId: 'product-1',
  type: 'manufacturer',
  provider: 'LG',
  startDate: '2026-11-20',
  durationMonths: 12,
  endDate: '2027-11-20',
  policyNumber: 'POL-001',
  coverage: 'Piezas y mano de obra',
  contactPhone: '+52 55 1234 5678',
  contactEmail: 'garantias@lg.com',
  isArchived: false,
  createdAt: '2026-11-21',
  updatedAt: '2026-11-21',
};

/** Garantía de dominio equivalente a `minimalRow()`, sin opcionales. */
const minimalWarranty: Warranty = {
  id: 'warranty-2',
  productId: 'product-2',
  type: 'store',
  provider: 'Amazon',
  startDate: '2026-11-20',
  durationMonths: 6,
  endDate: '2027-05-20',
  isArchived: true,
  createdAt: '2026-11-22',
  updatedAt: '2026-11-23',
};

describe('toWarranty', () => {
  test('convierte una fila completa en una garantía con todos los opcionales', () => {
    expect(toWarranty(fullQueryRow())).toEqual(fullWarranty);
  });

  test('convierte NULL en undefined e is_archived 1 en true', () => {
    const warranty = toWarranty(minimalQueryRow());

    expect(warranty).toEqual(minimalWarranty);
    expect(warranty.policyNumber).toBeUndefined();
    expect(warranty.coverage).toBeUndefined();
    expect(warranty.contactPhone).toBeUndefined();
    expect(warranty.contactEmail).toBeUndefined();
    expect(warranty.isArchived).toBe(true);
  });

  test('recalcula endDate ignorando la columna almacenada', () => {
    // Simula una columna derivada escrita fuera de los repositorios:
    // la rehidratación nunca confía en ella.
    const corrupted: WarrantyQueryRow = {
      ...fullQueryRow(),
      end_date: '1999-01-01',
    };

    const warranty = toWarranty(corrupted);

    expect(warranty.endDate).toBe('2027-11-20');
  });

  test('recalcula endDate con el ajuste de fin de mes de addMonths', () => {
    // '2027-01-31' + 1 mes no existe en el calendario: addMonths ajusta
    // al último día del mes destino ('2027-02-28'), regla que las
    // funciones de fecha de SQLite no replican.
    const row: WarrantyQueryRow = {
      ...fullQueryRow(),
      start_date: '2027-01-31',
      duration_months: 1,
      end_date: '2027-02-31',
    };

    const warranty = toWarranty(row);

    expect(warranty.endDate).toBe('2027-02-28');
  });

  test('propaga el DomainValidationError de la factoría con una duración inválida', () => {
    const row: WarrantyQueryRow = { ...fullQueryRow(), duration_months: 0 };

    let thrown: unknown;
    let didThrow = false;
    try {
      toWarranty(row);
    } catch (error) {
      didThrow = true;
      thrown = error;
    }

    if (!didThrow) {
      throw new Error("Se esperaba DomainValidationError con field='durationMonths'.");
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('durationMonths');
  });

  test('propaga el DomainValidationError cuando la garantía empieza antes de la compra', () => {
    const row: WarrantyQueryRow = { ...fullQueryRow(), start_date: '2026-11-10' };

    let thrown: unknown;
    let didThrow = false;
    try {
      toWarranty(row);
    } catch (error) {
      didThrow = true;
      thrown = error;
    }

    if (!didThrow) {
      throw new Error("Se esperaba DomainValidationError con field='startDate'.");
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('startDate');
  });
});

describe('toWarrantyRow', () => {
  test('convierte la entidad completa en una fila con is_archived 0', () => {
    expect(toWarrantyRow(fullWarranty)).toEqual(fullRow());
  });

  test('convierte los opcionales ausentes en NULL e isArchived true en 1', () => {
    const row = toWarrantyRow(minimalWarranty);

    expect(row).toEqual(minimalRow());
    expect(row.policy_number).toBeNull();
    expect(row.coverage).toBeNull();
    expect(row.contact_phone).toBeNull();
    expect(row.contact_email).toBeNull();
    expect(row.is_archived).toBe(1);
  });
});

describe('recorrido bidireccional', () => {
  test.each([
    ['completa', fullRow(), '2026-11-15'],
    ['mínima', minimalRow(), '2026-11-20'],
  ] as Array<[string, WarrantyRow, string]>)(
    'conserva la fila original en fila → garantía → fila (%s)',
    (_kind, row, productPurchaseDate) => {
      expect(
        toWarrantyRow(toWarranty({ ...row, product_purchase_date: productPurchaseDate })),
      ).toEqual(row);
    },
  );

  test.each([
    ['completa', fullWarranty, '2026-11-15'],
    ['mínima', minimalWarranty, '2026-11-20'],
  ] as Array<[string, Warranty, string]>)(
    'conserva la garantía original en garantía → fila → garantía (%s)',
    (_kind, warranty, productPurchaseDate) => {
      expect(
        toWarranty({ ...toWarrantyRow(warranty), product_purchase_date: productPurchaseDate }),
      ).toEqual(warranty);
    },
  );
});
