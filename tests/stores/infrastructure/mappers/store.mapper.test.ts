import {
  createStore,
  type Store,
} from '../../../../src/stores/domain/entities/store.entity';
import {
  toStore,
  toStoreRow,
  type StoreRow,
} from '../../../../src/stores/infrastructure/mappers/store.mapper';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/** Fila con todos los campos opcionales informados. */
function fullRow(): StoreRow {
  return {
    id: 'store-amazon',
    name: 'Amazon',
    website: 'https://www.amazon.com',
    phone: '+34 600 000 000',
    email: 'soporte@amazon.com',
    address: 'Calle Ejemplo 1',
    created_at: '2026-12-01',
  };
}

/** Fila con todos los campos opcionales a `NULL`. */
function nullsRow(): StoreRow {
  return {
    id: 'store-local',
    name: 'Tienda local',
    website: null,
    phone: null,
    email: null,
    address: null,
    created_at: '2026-12-02',
  };
}

/** Tienda de dominio equivalente a `fullRow()`. */
const fullStore: Store = {
  id: 'store-amazon',
  name: 'Amazon',
  website: 'https://www.amazon.com',
  phone: '+34 600 000 000',
  email: 'soporte@amazon.com',
  address: 'Calle Ejemplo 1',
  createdAt: '2026-12-01',
};

/** Tienda de dominio equivalente a `nullsRow()`, sin opcionales. */
const optionalsStore: Store = {
  id: 'store-local',
  name: 'Tienda local',
  createdAt: '2026-12-02',
};

describe('toStore', () => {
  test('convierte una fila completa en una tienda de dominio', () => {
    expect(toStore(fullRow())).toEqual(fullStore);
  });

  test('lee los NULL como undefined', () => {
    const store = toStore(nullsRow());

    expect(store).toEqual(optionalsStore);
    expect(store.website).toBeUndefined();
    expect(store.phone).toBeUndefined();
    expect(store.email).toBeUndefined();
    expect(store.address).toBeUndefined();
  });

  test('propaga el DomainValidationError de la factoría cuando la fila está corrupta', () => {
    const row: StoreRow = { ...fullRow(), name: '' };

    let thrown: unknown;
    let didThrow = false;
    try {
      toStore(row);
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
});

describe('toStoreRow', () => {
  test('convierte una tienda completa en una fila', () => {
    expect(toStoreRow(fullStore)).toEqual(fullRow());
  });

  test('escribe los undefined como NULL', () => {
    const row = toStoreRow(optionalsStore);

    expect(row).toEqual(nullsRow());
    expect(row.website).toBeNull();
    expect(row.phone).toBeNull();
    expect(row.email).toBeNull();
    expect(row.address).toBeNull();
  });
});

describe('recorrido bidireccional', () => {
  test.each([
    ['completa', fullRow()],
    ['con NULL', nullsRow()],
  ] as Array<[string, StoreRow]>)(
    'conserva la fila original en fila → tienda → fila (%s)',
    (_kind, row) => {
      expect(toStoreRow(toStore(row))).toEqual(row);
    },
  );

  test.each([
    ['completa', fullStore],
    ['sin opcionales', optionalsStore],
  ] as Array<[string, Store]>)(
    'conserva la tienda original en tienda → fila → tienda (%s)',
    (_kind, store) => {
      expect(toStore(toStoreRow(store))).toEqual(store);
    },
  );

  test('conserva una tienda creada con la factoría en tienda → fila → tienda', () => {
    const store = createStore(fullStore);
    expect(toStore(toStoreRow(store))).toEqual(store);
  });
});
