import {
  calculateWarrantyEndDate,
  createWarranty,
  getWarrantyStatus,
  updateWarranty,
  type WarrantyInput,
} from '../../../../src/warranties/domain/entities/warranty.entity';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/** Fecha de compra del producto asociado (fixture local de la suite). */
const PURCHASE_DATE = '2026-11-15';

/** Datos base válidos: inicio el mismo día de la compra, 12 meses. */
function validWarrantyInput(): WarrantyInput {
  return {
    id: 'warranty-1',
    productId: 'product-1',
    type: 'manufacturer',
    provider: 'Bosch México',
    startDate: '2026-11-15',
    durationMonths: 12,
    policyNumber: 'POL-2026-7788',
    coverage: 'Defectos de fábrica',
    contactPhone: '+52 55 1234 5678',
    contactEmail: 'garantias@bosch.mx',
    isArchived: false,
    createdAt: '2026-11-16',
    updatedAt: '2026-11-16',
  };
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

describe('calculateWarrantyEndDate', () => {
  test('suma meses enteros a la fecha de inicio', () => {
    expect(calculateWarrantyEndDate('2026-11-15', 12)).toBe('2027-11-15');
    expect(calculateWarrantyEndDate('2026-11-15', 1)).toBe('2026-12-15');
  });

  test('ajusta al último día del mes destino cuando el día no existe', () => {
    expect(calculateWarrantyEndDate('2026-01-31', 1)).toBe('2026-02-28');
    expect(calculateWarrantyEndDate('2024-01-31', 1)).toBe('2024-02-29');
  });

  test('conserva el día de inicio cuando existe en el mes destino', () => {
    expect(calculateWarrantyEndDate('2026-02-28', 1)).toBe('2026-03-28');
  });

  test('lanza DomainValidationError si la fecha no es válida', () => {
    expectDomainValidation('date', () =>
      calculateWarrantyEndDate('2026-02-30', 12),
    );
  });

  test('lanza DomainValidationError si los meses no son enteros', () => {
    expectDomainValidation('months', () =>
      calculateWarrantyEndDate('2026-11-15', 12.5),
    );
  });
});

describe('createWarranty', () => {
  test('crea una garantía válida calculando endDate automáticamente', () => {
    const input = validWarrantyInput();
    const warranty = createWarranty(input, PURCHASE_DATE);

    expect(warranty.endDate).toBe('2027-11-15');
    expect(warranty.id).toBe('warranty-1');
    expect(warranty.productId).toBe('product-1');
    expect(warranty.type).toBe('manufacturer');
    expect(warranty.provider).toBe('Bosch México');
    expect(warranty.durationMonths).toBe(12);
    expect(warranty.isArchived).toBe(false);
    expect(warranty).not.toBe(input);
  });

  test('ajusta endDate al último día del mes destino', () => {
    const warranty = createWarranty(
      { ...validWarrantyInput(), startDate: '2026-01-31', durationMonths: 1 },
      '2026-01-31',
    );

    expect(warranty.endDate).toBe('2026-02-28');
  });

  test('ajusta endDate al 29 de febrero en años bisiestos', () => {
    const warranty = createWarranty(
      { ...validWarrantyInput(), startDate: '2024-01-31', durationMonths: 1 },
      '2024-01-31',
    );

    expect(warranty.endDate).toBe('2024-02-29');
  });

  test.each([[1, '2026-12-15'], [240, '2046-11-15']] as const)(
    'acepta la duración límite %p calculando endDate %p',
    (months, endDate) => {
      const warranty = createWarranty(
        { ...validWarrantyInput(), durationMonths: months },
        PURCHASE_DATE,
      );

      expect(warranty.durationMonths).toBe(months);
      expect(warranty.endDate).toBe(endDate);
    },
  );

  test.each([0, -1, 241, 12.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'lanza DomainValidationError para durationMonths=%p',
    (months) => {
      expectDomainValidation('durationMonths', () =>
        createWarranty(
          { ...validWarrantyInput(), durationMonths: months },
          PURCHASE_DATE,
        ),
      );
    },
  );

  test.each(['', '2026-2-1', '2026-02-30', 'no-una-fecha'])(
    "lanza DomainValidationError si 'startDate' es '%p'",
    (startDate) => {
      expectDomainValidation('startDate', () =>
        createWarranty({ ...validWarrantyInput(), startDate }, PURCHASE_DATE),
      );
    },
  );

  test.each(['', '2026-13-01', '31-12-2026'])(
    "lanza DomainValidationError si 'productPurchaseDate' es '%p'",
    (purchaseDate) => {
      expectDomainValidation('productPurchaseDate', () =>
        createWarranty(validWarrantyInput(), purchaseDate),
      );
    },
  );

  test("lanza DomainValidationError si 'startDate' es anterior a la compra", () => {
    expectDomainValidation('startDate', () =>
      createWarranty(
        { ...validWarrantyInput(), startDate: '2026-11-14' },
        PURCHASE_DATE,
      ),
    );
  });

  test.each(['2026-11-15', '2026-11-20'])(
    "acepta un inicio '%p' igual o posterior a la compra",
    (startDate) => {
      expect(() =>
        createWarranty({ ...validWarrantyInput(), startDate }, PURCHASE_DATE),
      ).not.toThrow();
    },
  );

  test('recorta provider y normaliza los opcionales de texto', () => {
    const warranty = createWarranty(
      {
        ...validWarrantyInput(),
        provider: '  Bosch México  ',
        policyNumber: '  POL-2026-7788  ',
        coverage: '  Defectos de fábrica  ',
        contactPhone: '  +52 55 1234 5678  ',
        contactEmail: '  garantias@bosch.mx  ',
      },
      PURCHASE_DATE,
    );

    expect(warranty.provider).toBe('Bosch México');
    expect(warranty.policyNumber).toBe('POL-2026-7788');
    expect(warranty.coverage).toBe('Defectos de fábrica');
    expect(warranty.contactPhone).toBe('+52 55 1234 5678');
    expect(warranty.contactEmail).toBe('garantias@bosch.mx');
  });

  test('convierte los opcionales vacíos o de espacios en undefined', () => {
    const warranty = createWarranty(
      {
        ...validWarrantyInput(),
        policyNumber: '',
        coverage: '   ',
        contactPhone: '',
        contactEmail: '   ',
      },
      PURCHASE_DATE,
    );

    expect(warranty.policyNumber).toBeUndefined();
    expect(warranty.coverage).toBeUndefined();
    expect(warranty.contactPhone).toBeUndefined();
    expect(warranty.contactEmail).toBeUndefined();
  });

  test('deja como undefined los opcionales no proporcionados', () => {
    const warranty = createWarranty(
      {
        id: 'warranty-1',
        productId: 'product-1',
        type: 'store',
        provider: 'Tienda Centro',
        startDate: '2026-11-15',
        durationMonths: 24,
        isArchived: false,
        createdAt: '2026-11-16',
        updatedAt: '2026-11-16',
      },
      PURCHASE_DATE,
    );

    expect(warranty.policyNumber).toBeUndefined();
    expect(warranty.coverage).toBeUndefined();
    expect(warranty.contactPhone).toBeUndefined();
    expect(warranty.contactEmail).toBeUndefined();
  });
});

describe('getWarrantyStatus', () => {
  const warranty = createWarranty(validWarrantyInput(), PURCHASE_DATE); // endDate '2027-11-15'

  test.each([
    ['2026-12-01', 'active'],
    ['2027-10-20', 'expiring'],
    ['2027-11-15', 'expiring'],
    ['2027-11-16', 'expired'],
    ['2028-01-01', 'expired'],
  ] as const)("para today='%p' devuelve '%p'", (today, status) => {
    expect(getWarrantyStatus(warranty, today, 30)).toBe(status);
  });

  test('incluye el día exacto del umbral como expiring', () => {
    // '2027-10-16' está a 30 días de '2027-11-15': en el límite inclusive.
    expect(getWarrantyStatus(warranty, '2027-10-16', 30)).toBe('expiring');
  });

  test('un día más allá del umbral sigue activo', () => {
    expect(getWarrantyStatus(warranty, '2027-10-15', 30)).toBe('active');
  });

  test('umbral 0: solo el día de fin es expiring', () => {
    expect(getWarrantyStatus(warranty, '2027-11-15', 0)).toBe('expiring');
    expect(getWarrantyStatus(warranty, '2027-11-14', 0)).toBe('active');
  });
});

describe('updateWarranty', () => {
  test('aplica cambios parciales conservando el resto y el endDate', () => {
    const original = createWarranty(validWarrantyInput(), PURCHASE_DATE);
    const updated = updateWarranty(
      original,
      { provider: '  Makita México  ' },
      PURCHASE_DATE,
    );

    expect(updated.provider).toBe('Makita México');
    expect(updated.endDate).toBe('2027-11-15');
    expect(updated.type).toBe(original.type);
    expect(updated.startDate).toBe(original.startDate);
    expect(updated.durationMonths).toBe(original.durationMonths);
    expect(updated.policyNumber).toBe(original.policyNumber);
    expect(updated.coverage).toBe(original.coverage);
    expect(updated.contactPhone).toBe(original.contactPhone);
    expect(updated.contactEmail).toBe(original.contactEmail);
    expect(updated.isArchived).toBe(original.isArchived);
    expect(updated.updatedAt).toBe(original.updatedAt);
    expect(updated.id).toBe('warranty-1');
    expect(updated.productId).toBe('product-1');
    expect(updated.createdAt).toBe('2026-11-16');
  });

  test('recalcula endDate al cambiar durationMonths', () => {
    const original = createWarranty(validWarrantyInput(), PURCHASE_DATE);
    const updated = updateWarranty(original, { durationMonths: 24 }, PURCHASE_DATE);

    expect(updated.endDate).toBe('2028-11-15');
    expect(original.endDate).toBe('2027-11-15');
  });

  test('recalcula endDate al cambiar startDate', () => {
    const updated = updateWarranty(
      createWarranty(validWarrantyInput(), PURCHASE_DATE),
      { startDate: '2026-11-20' },
      PURCHASE_DATE,
    );

    expect(updated.endDate).toBe('2027-11-20');
  });

  test('recalcula endDate con ajuste a fin de mes', () => {
    const original = createWarranty(
      { ...validWarrantyInput(), startDate: '2026-01-31', durationMonths: 12 },
      '2026-01-31',
    );
    const updated = updateWarranty(
      original,
      { durationMonths: 1 },
      '2026-01-31',
    );

    expect(updated.endDate).toBe('2026-02-28');
  });

  test("'type' y 'isArchived' son actualizables", () => {
    const original = createWarranty(validWarrantyInput(), PURCHASE_DATE);
    const updated = updateWarranty(
      original,
      { type: 'extended', isArchived: true },
      PURCHASE_DATE,
    );

    expect(updated.type).toBe('extended');
    expect(updated.isArchived).toBe(true);
    expect(original.type).toBe('manufacturer');
    expect(original.isArchived).toBe(false);
  });

  test("'updatedAt' es actualizable y se conserva si se omite", () => {
    const original = createWarranty(validWarrantyInput(), PURCHASE_DATE);
    const updated = updateWarranty(
      original,
      { updatedAt: '2026-12-04' },
      PURCHASE_DATE,
    );

    expect(updated.updatedAt).toBe('2026-12-04');

    const untouched = updateWarranty(original, { provider: 'Otro' }, PURCHASE_DATE);
    expect(untouched.updatedAt).toBe(original.updatedAt);
  });

  test('conserva los opcionales de texto al omitirlos o pasar undefined', () => {
    const original = createWarranty(validWarrantyInput(), PURCHASE_DATE);
    const updated = updateWarranty(
      original,
      { policyNumber: undefined, coverage: undefined },
      PURCHASE_DATE,
    );

    expect(updated).toEqual(original);
    expect(updated).not.toBe(original);
  });

  test('borra los opcionales de texto al pasar cadenas vacías o de espacios', () => {
    const original = createWarranty(validWarrantyInput(), PURCHASE_DATE);
    const updated = updateWarranty(
      original,
      {
        policyNumber: '',
        coverage: '   ',
        contactPhone: '',
        contactEmail: '   ',
      },
      PURCHASE_DATE,
    );

    expect(updated.policyNumber).toBeUndefined();
    expect(updated.coverage).toBeUndefined();
    expect(updated.contactPhone).toBeUndefined();
    expect(updated.contactEmail).toBeUndefined();
    expect(updated.provider).toBe(original.provider);
  });

  test("revalida y lanza si el nuevo 'startDate' es anterior a la compra", () => {
    expectDomainValidation('startDate', () =>
      updateWarranty(
        createWarranty(validWarrantyInput(), PURCHASE_DATE),
        { startDate: '2026-11-14' },
        PURCHASE_DATE,
      ),
    );
  });

  test.each(['', '2026-2-1', '2026-02-30'])(
    "revalida y lanza si el nuevo 'startDate' es '%p'",
    (startDate) => {
      expectDomainValidation('startDate', () =>
        updateWarranty(
          createWarranty(validWarrantyInput(), PURCHASE_DATE),
          { startDate },
          PURCHASE_DATE,
        ),
      );
    },
  );

  test.each([0, 241, 12.5])(
    'revalida y lanza para durationMonths=%p',
    (months) => {
      expectDomainValidation('durationMonths', () =>
        updateWarranty(
          createWarranty(validWarrantyInput(), PURCHASE_DATE),
          { durationMonths: months },
          PURCHASE_DATE,
        ),
      );
    },
  );

  test('no muta la garantía original', () => {
    const original = createWarranty(validWarrantyInput(), PURCHASE_DATE);
    const updated = updateWarranty(
      original,
      {
        provider: '  Makita México  ',
        durationMonths: 24,
        policyNumber: '',
        isArchived: true,
        updatedAt: '2026-12-04',
      },
      PURCHASE_DATE,
    );

    expect(updated).not.toBe(original);
    expect(original.provider).toBe('Bosch México');
    expect(original.durationMonths).toBe(12);
    expect(original.endDate).toBe('2027-11-15');
    expect(original.policyNumber).toBe('POL-2026-7788');
    expect(original.isArchived).toBe(false);
    expect(original.updatedAt).toBe('2026-11-16');
  });
});
