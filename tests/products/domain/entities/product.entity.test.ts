import {
  createProduct,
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
