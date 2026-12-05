import {
  createProduct,
  updateProduct,
  type Product,
} from '../../../../src/products/domain/entities/product.entity';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import {
  createMoney,
  SUPPORTED_CURRENCIES,
  type Money,
} from '../../../../src/shared/domain/value-objects/money.vo';

/** Datos base válidos con todos los opcionales presentes. */
function validProduct(): Product {
  return {
    id: 'product-1',
    name: 'Taladro percutor',
    brand: 'Bosch',
    model: 'GSB 18V-55',
    serialNumber: 'SN-9901234',
    categoryId: 'category-system-electronica',
    storeId: 'store-1',
    purchaseDate: '2026-11-15',
    purchasePrice: money(129990, 'MXN'),
    imageUri: 'file:///tmp/taladro.jpg',
    notes: 'Comprado con factura digital',
    createdAt: '2026-11-16',
    updatedAt: '2026-11-16',
  };
}

/**
 * Simula un `Money` reconstruido desde persistencia, donde el tipo
 * `CurrencyCode` no existe en runtime y `createProduct` debe revalidarlo.
 */
function money(amountCents: number, currency: string): Money {
  return { amountCents, currency } as unknown as Money;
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

describe('createProduct', () => {
  test('crea un producto válido devolviendo una nueva instancia', () => {
    const input = validProduct();
    const product = createProduct(input);

    expect(product).toEqual(input);
    expect(product).not.toBe(input);
  });

  test("normaliza 'name' y 'categoryId' recortando espacios", () => {
    const product = createProduct({
      ...validProduct(),
      name: '  Taladro percutor  ',
      categoryId: '  category-system-electronica  ',
    });

    expect(product.name).toBe('Taladro percutor');
    expect(product.categoryId).toBe('category-system-electronica');
  });

  test('normaliza los opcionales de texto recortando espacios', () => {
    const product = createProduct({
      ...validProduct(),
      brand: '  Bosch  ',
      model: '  GSB 18V-55  ',
      serialNumber: '  SN-9901234  ',
      storeId: '  store-1  ',
      imageUri: '  file:///tmp/taladro.jpg  ',
      notes: '  Comprado con factura digital  ',
    });

    expect(product.brand).toBe('Bosch');
    expect(product.model).toBe('GSB 18V-55');
    expect(product.serialNumber).toBe('SN-9901234');
    expect(product.storeId).toBe('store-1');
    expect(product.imageUri).toBe('file:///tmp/taladro.jpg');
    expect(product.notes).toBe('Comprado con factura digital');
  });

  test('convierte los opcionales de texto vacíos o de espacios en undefined', () => {
    const product = createProduct({
      ...validProduct(),
      brand: '',
      model: '   ',
      serialNumber: '',
      storeId: '   ',
      imageUri: '',
      notes: '   ',
    });

    expect(product.brand).toBeUndefined();
    expect(product.model).toBeUndefined();
    expect(product.serialNumber).toBeUndefined();
    expect(product.storeId).toBeUndefined();
    expect(product.imageUri).toBeUndefined();
    expect(product.notes).toBeUndefined();
  });

  test('deja como undefined los opcionales no proporcionados', () => {
    const product = createProduct({
      id: 'product-1',
      name: 'Taladro percutor',
      categoryId: 'category-system-electronica',
      purchaseDate: '2026-11-15',
      createdAt: '2026-11-16',
      updatedAt: '2026-11-16',
    });

    expect(product.brand).toBeUndefined();
    expect(product.model).toBeUndefined();
    expect(product.serialNumber).toBeUndefined();
    expect(product.storeId).toBeUndefined();
    expect(product.purchasePrice).toBeUndefined();
    expect(product.imageUri).toBeUndefined();
    expect(product.notes).toBeUndefined();
  });

  test.each(['', '   '])(
    "lanza DomainValidationError si 'name' es '%p'",
    (name) => {
      expectDomainValidation('name', () =>
        createProduct({ ...validProduct(), name }),
      );
    },
  );

  test.each(['', '   '])(
    "lanza DomainValidationError si 'categoryId' es '%p'",
    (categoryId) => {
      expectDomainValidation('categoryId', () =>
        createProduct({ ...validProduct(), categoryId }),
      );
    },
  );

  describe("'purchaseDate'", () => {
    test('acepta y conserva una fecha ISO válida', () => {
      const product = createProduct({
        ...validProduct(),
        purchaseDate: '2024-02-29',
      });

      expect(product.purchaseDate).toBe('2024-02-29');
    });

    test.each([
      '',
      '15-11-2026',
      '2026-2-1',
      '2026-13-01',
      '2026-00-10',
      '2026-02-30',
      '2026-04-31',
      'no-una-fecha',
    ])("lanza DomainValidationError para '%p'", (purchaseDate) => {
      expectDomainValidation('purchaseDate', () =>
        createProduct({ ...validProduct(), purchaseDate }),
      );
    });
  });

  describe("'purchasePrice'", () => {
    test('acepta un importe válido construido con createMoney', () => {
      const product = createProduct({
        ...validProduct(),
        purchasePrice: createMoney(129990, 'MXN'),
      });

      expect(product.purchasePrice).toEqual({
        amountCents: 129990,
        currency: 'MXN',
      });
    });

    test('acepta el límite válido de 0 centavos', () => {
      const product = createProduct({
        ...validProduct(),
        purchasePrice: createMoney(0, 'MXN'),
      });

      expect(product.purchasePrice?.amountCents).toBe(0);
    });

    test.each([-1, 12.5, Number.NaN, Number.POSITIVE_INFINITY])(
      'lanza DomainValidationError para amountCents=%p',
      (amountCents) => {
        expectDomainValidation('amountCents', () =>
          createProduct({ ...validProduct(), purchasePrice: money(amountCents, 'MXN') }),
        );
      },
    );

    test.each(['GBP', 'mxn', ''])(
      "lanza DomainValidationError para la moneda '%p'",
      (currency) => {
        expectDomainValidation('currency', () =>
          createProduct({ ...validProduct(), purchasePrice: money(129990, currency) }),
        );
      },
    );

    test.each(SUPPORTED_CURRENCIES)("acepta la moneda soportada '%p'", (currency) => {
      expect(() =>
        createProduct({ ...validProduct(), purchasePrice: money(129990, currency) }),
      ).not.toThrow();
    });
  });
});

describe('updateProduct', () => {
  test('aplica cambios parciales conservando el resto, id y createdAt', () => {
    const original = createProduct(validProduct());
    const updated = updateProduct(original, { name: 'Sierra circular' });

    expect(updated.name).toBe('Sierra circular');
    expect(updated.brand).toBe(original.brand);
    expect(updated.model).toBe(original.model);
    expect(updated.serialNumber).toBe(original.serialNumber);
    expect(updated.categoryId).toBe(original.categoryId);
    expect(updated.storeId).toBe(original.storeId);
    expect(updated.purchaseDate).toBe(original.purchaseDate);
    expect(updated.purchasePrice).toEqual(original.purchasePrice);
    expect(updated.imageUri).toBe(original.imageUri);
    expect(updated.notes).toBe(original.notes);
    expect(updated.updatedAt).toBe(original.updatedAt);
    expect(updated.id).toBe('product-1');
    expect(updated.createdAt).toBe('2026-11-16');
  });

  test('actualiza varios campos y recorta los valores de texto', () => {
    const updated = updateProduct(createProduct(validProduct()), {
      name: '  Sierra circular  ',
      brand: '  Makita  ',
      storeId: '  store-2  ',
      notes: '  Con estuche  ',
    });

    expect(updated.name).toBe('Sierra circular');
    expect(updated.brand).toBe('Makita');
    expect(updated.storeId).toBe('store-2');
    expect(updated.notes).toBe('Con estuche');
  });

  test('conserva los opcionales de texto al omitirlos o pasar undefined', () => {
    const original = createProduct(validProduct());
    const updated = updateProduct(original, {
      brand: undefined,
      model: undefined,
      notes: undefined,
    });

    expect(updated).toEqual(original);
    expect(updated).not.toBe(original);
  });

  test('borra los opcionales de texto al pasar cadenas vacías o de espacios', () => {
    const original = createProduct(validProduct());
    const updated = updateProduct(original, {
      brand: '',
      model: '   ',
      serialNumber: '',
      storeId: '   ',
      imageUri: '',
      notes: '   ',
    });

    expect(updated.brand).toBeUndefined();
    expect(updated.model).toBeUndefined();
    expect(updated.serialNumber).toBeUndefined();
    expect(updated.storeId).toBeUndefined();
    expect(updated.imageUri).toBeUndefined();
    expect(updated.notes).toBeUndefined();
    expect(updated.name).toBe(original.name);
    expect(updated.purchasePrice).toEqual(original.purchasePrice);
  });

  describe("'purchasePrice'", () => {
    test('conserva el importe actual si se omite en los cambios', () => {
      const original = createProduct(validProduct());
      const updated = updateProduct(original, { name: 'Sierra circular' });

      expect(updated.purchasePrice).toEqual({
        amountCents: 129990,
        currency: 'MXN',
      });
      expect(original.purchasePrice).toEqual({
        amountCents: 129990,
        currency: 'MXN',
      });
    });

    test('establece un nuevo importe válido', () => {
      const updated = updateProduct(createProduct(validProduct()), {
        purchasePrice: createMoney(459900, 'USD'),
      });

      expect(updated.purchasePrice).toEqual({
        amountCents: 459900,
        currency: 'USD',
      });
    });

    test('lo borra al pasarlo explícitamente como undefined', () => {
      const updated = updateProduct(createProduct(validProduct()), {
        purchasePrice: undefined,
      });

      expect(updated.purchasePrice).toBeUndefined();
    });

    test('puede pasar de no tener importe a tener uno', () => {
      const original = createProduct({
        ...validProduct(),
        purchasePrice: undefined,
      });
      const updated = updateProduct(original, {
        purchasePrice: createMoney(100, 'COP'),
      });

      expect(updated.purchasePrice).toEqual({
        amountCents: 100,
        currency: 'COP',
      });
    });

    test('lo conserva como undefined si el original no lo tenía', () => {
      const original = createProduct({
        ...validProduct(),
        purchasePrice: undefined,
      });
      const updated = updateProduct(original, { name: 'Sierra circular' });

      expect(updated.purchasePrice).toBeUndefined();
    });

    test.each([-1, 0.5])(
      'revalida el nuevo importe y lanza para amountCents=%p',
      (amountCents) => {
        expectDomainValidation('amountCents', () =>
          updateProduct(createProduct(validProduct()), {
            purchasePrice: money(amountCents, 'MXN'),
          }),
        );
      },
    );

    test('revalida la nueva moneda y lanza para una no soportada', () => {
      expectDomainValidation('currency', () =>
        updateProduct(createProduct(validProduct()), {
          purchasePrice: money(129990, 'GBP'),
        }),
      );
    });
  });

  test("'updatedAt' es actualizable y se conserva si se omite", () => {
    const original = createProduct(validProduct());
    const updated = updateProduct(original, { updatedAt: '2026-12-04' });

    expect(updated.updatedAt).toBe('2026-12-04');
    expect(updated.createdAt).toBe('2026-11-16');

    const untouched = updateProduct(original, { name: 'Sierra circular' });
    expect(untouched.updatedAt).toBe(original.updatedAt);
  });

  test.each(['', '   '])(
    "lanza DomainValidationError si el cambio de 'name' es '%p'",
    (name) => {
      expectDomainValidation('name', () =>
        updateProduct(createProduct(validProduct()), { name }),
      );
    },
  );

  test("lanza DomainValidationError si el cambio de 'categoryId' está vacío", () => {
    expectDomainValidation('categoryId', () =>
      updateProduct(createProduct(validProduct()), { categoryId: '' }),
    );
  });

  test("lanza DomainValidationError si el cambio de 'purchaseDate' es inválida", () => {
    expectDomainValidation('purchaseDate', () =>
      updateProduct(createProduct(validProduct()), {
        purchaseDate: '2026-02-30',
      }),
    );
  });

  test('no muta el producto original', () => {
    const original = createProduct(validProduct());
    const updated = updateProduct(original, {
      name: '  Sierra circular  ',
      brand: '',
      purchasePrice: undefined,
      updatedAt: '2026-12-04',
    });

    expect(updated).not.toBe(original);
    expect(original.name).toBe('Taladro percutor');
    expect(original.brand).toBe('Bosch');
    expect(original.purchasePrice).toEqual({
      amountCents: 129990,
      currency: 'MXN',
    });
    expect(original.updatedAt).toBe('2026-11-16');
  });
});
