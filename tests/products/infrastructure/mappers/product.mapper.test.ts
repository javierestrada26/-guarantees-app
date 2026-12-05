import { type Product } from '../../../../src/products/domain/entities/product.entity';
import {
  toProduct,
  toProductRow,
  type ProductRow,
} from '../../../../src/products/infrastructure/mappers/product.mapper';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import { type CurrencyCode } from '../../../../src/shared/domain/value-objects/money.vo';

/** Fila completa con precio y todos los opcionales informados. */
function fullRow(): ProductRow {
  return {
    id: 'product-1',
    name: 'Televisor OLED',
    brand: 'LG',
    model: 'OLED55C3',
    serial_number: 'SN-001',
    category_id: 'category-system-electronica',
    store_id: 'store-amazon',
    purchase_date: '2026-11-15',
    purchase_price_amount_cents: 150000,
    purchase_price_currency: 'MXN',
    image_uri: 'file:///imagen.png',
    notes: 'Garantía extendida contratada',
    created_at: '2026-11-16',
    updated_at: '2026-11-16',
  };
}

/** Fila sin precio y con todos los opcionales a `NULL`. */
function noPriceRow(): ProductRow {
  return {
    id: 'product-2',
    name: 'Cafetera',
    brand: null,
    model: null,
    serial_number: null,
    category_id: 'category-system-electrodomesticos',
    store_id: null,
    purchase_date: '2026-11-20',
    purchase_price_amount_cents: null,
    purchase_price_currency: null,
    image_uri: null,
    notes: null,
    created_at: '2026-11-21',
    updated_at: '2026-11-21',
  };
}

/** Producto de dominio equivalente a `fullRow()`. */
const fullProduct: Product = {
  id: 'product-1',
  name: 'Televisor OLED',
  brand: 'LG',
  model: 'OLED55C3',
  serialNumber: 'SN-001',
  categoryId: 'category-system-electronica',
  storeId: 'store-amazon',
  purchaseDate: '2026-11-15',
  purchasePrice: { amountCents: 150000, currency: 'MXN' },
  imageUri: 'file:///imagen.png',
  notes: 'Garantía extendida contratada',
  createdAt: '2026-11-16',
  updatedAt: '2026-11-16',
};

/** Producto de dominio equivalente a `noPriceRow()`, sin opcionales. */
const noPriceProduct: Product = {
  id: 'product-2',
  name: 'Cafetera',
  categoryId: 'category-system-electrodomesticos',
  purchaseDate: '2026-11-20',
  createdAt: '2026-11-21',
  updatedAt: '2026-11-21',
};

describe('toProduct', () => {
  test('convierte una fila completa en un producto con Money', () => {
    expect(toProduct(fullRow())).toEqual(fullProduct);
  });

  test('convierte una fila sin precio en un producto sin purchasePrice', () => {
    const product = toProduct(noPriceRow());

    expect(product).toEqual(noPriceProduct);
    expect(product.purchasePrice).toBeUndefined();
    expect(product.brand).toBeUndefined();
    expect(product.storeId).toBeUndefined();
  });

  test.each([
    ['solo importe', { ...fullRow(), purchase_price_currency: null }],
    ['solo moneda', { ...fullRow(), purchase_price_amount_cents: null }],
  ] as Array<[string, ProductRow]>)(
    'lanza DomainValidationError en purchasePrice con %p persistido',
    (_kind, row) => {
      let thrown: unknown;
      let didThrow = false;
      try {
        toProduct(row);
      } catch (error) {
        didThrow = true;
        thrown = error;
      }

      if (!didThrow) {
        throw new Error(
          "Se esperaba DomainValidationError con field='purchasePrice'.",
        );
      }

      expect(thrown).toBeInstanceOf(DomainValidationError);
      expect((thrown as DomainValidationError).field).toBe('purchasePrice');
    },
  );

  test('propaga el DomainValidationError de la factoría cuando la fila está corrupta', () => {
    const row: ProductRow = { ...fullRow(), name: '' };

    let thrown: unknown;
    let didThrow = false;
    try {
      toProduct(row);
    } catch (error) {
      didThrow = true;
      thrown = error;
    }

    if (!didThrow) {
      throw new Error("Se esperaba DomainValidationError con field='name'.");
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('name');
  });

  test('valida la moneda en runtime aunque la fila la declare tipada', () => {
    // Simula datos corruptos que violan el tipo declarado de la fila: el
    // cast es necesario para construir el doble, pero `createMoney`
    // sigue validando en runtime y propaga su error sin envolver.
    const corrupted: string = 'XYZ';
    const row: ProductRow = {
      ...fullRow(),
      purchase_price_currency: corrupted as CurrencyCode,
    };

    let thrown: unknown;
    let didThrow = false;
    try {
      toProduct(row);
    } catch (error) {
      didThrow = true;
      thrown = error;
    }

    if (!didThrow) {
      throw new Error("Se esperaba DomainValidationError con field='currency'.");
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('currency');
  });
});

describe('toProductRow', () => {
  test('descompone el Money en las dos columnas de precio', () => {
    expect(toProductRow(fullProduct)).toEqual(fullRow());
  });

  test('convierte la ausencia de precio en NULL en ambas columnas', () => {
    const row = toProductRow(noPriceProduct);

    expect(row).toEqual(noPriceRow());
    expect(row.purchase_price_amount_cents).toBeNull();
    expect(row.purchase_price_currency).toBeNull();
    expect(row.brand).toBeNull();
    expect(row.store_id).toBeNull();
  });
});

describe('recorrido bidireccional', () => {
  test.each([
    ['completa', fullRow()],
    ['sin precio', noPriceRow()],
  ] as Array<[string, ProductRow]>)(
    'conserva la fila original en fila → producto → fila (%s)',
    (_kind, row) => {
      expect(toProductRow(toProduct(row))).toEqual(row);
    },
  );

  test.each([
    ['completo', fullProduct],
    ['sin precio', noPriceProduct],
  ] as Array<[string, Product]>)(
    'conserva el producto original en producto → fila → producto (%s)',
    (_kind, product) => {
      expect(toProduct(toProductRow(product))).toEqual(product);
    },
  );
});
