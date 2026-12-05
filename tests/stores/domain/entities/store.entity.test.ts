import {
  createStore,
  updateStore,
  type Store,
} from '../../../../src/stores/domain/entities/store.entity';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/** Datos base válidos con todos los opcionales presentes. */
function validStore(): Store {
  return {
    id: 'store-1',
    name: 'Tienda Centro',
    website: 'https://tiendacentro.mx',
    phone: '+52 55 1234 5678',
    email: 'contacto@tiendacentro.mx',
    address: 'Av. Reforma 100',
    createdAt: '2026-12-01',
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

describe('createStore', () => {
  test('crea una tienda válida devolviendo una nueva instancia', () => {
    const input = validStore();
    const store = createStore(input);

    expect(store).toEqual(input);
    expect(store).not.toBe(input);
  });

  test("normaliza 'name' recortando espacios", () => {
    const store = createStore({ ...validStore(), name: '  Tienda Centro  ' });

    expect(store.name).toBe('Tienda Centro');
  });

  test('normaliza los campos opcionales recortando espacios', () => {
    const store = createStore({
      ...validStore(),
      website: '  https://tiendacentro.mx  ',
      phone: '  +52 55 1234 5678  ',
      email: '  contacto@tiendacentro.mx  ',
      address: '  Av. Reforma 100  ',
    });

    expect(store.website).toBe('https://tiendacentro.mx');
    expect(store.phone).toBe('+52 55 1234 5678');
    expect(store.email).toBe('contacto@tiendacentro.mx');
    expect(store.address).toBe('Av. Reforma 100');
  });

  test('convierte los opcionales vacíos o de espacios en undefined', () => {
    const store = createStore({
      ...validStore(),
      website: '',
      phone: '   ',
      email: '',
      address: '   ',
    });

    expect(store.website).toBeUndefined();
    expect(store.phone).toBeUndefined();
    expect(store.email).toBeUndefined();
    expect(store.address).toBeUndefined();
  });

  test('deja como undefined los opcionales no proporcionados', () => {
    const store = createStore({
      id: 'store-1',
      name: 'Tienda Centro',
      createdAt: '2026-12-01',
    });

    expect(store.name).toBe('Tienda Centro');
    expect(store.website).toBeUndefined();
    expect(store.phone).toBeUndefined();
    expect(store.email).toBeUndefined();
    expect(store.address).toBeUndefined();
  });

  test.each(['', '   '])(
    "lanza DomainValidationError si 'name' es '%p'",
    (name) => {
      expectDomainValidation('name', () =>
        createStore({ ...validStore(), name }),
      );
    },
  );
});

describe('updateStore', () => {
  test('aplica cambios parciales conservando el resto, id y createdAt', () => {
    const original = createStore(validStore());
    const updated = updateStore(original, { phone: '+52 55 8765 4321' });

    expect(updated.phone).toBe('+52 55 8765 4321');
    expect(updated.name).toBe(original.name);
    expect(updated.website).toBe(original.website);
    expect(updated.email).toBe(original.email);
    expect(updated.address).toBe(original.address);
    expect(updated.id).toBe('store-1');
    expect(updated.createdAt).toBe('2026-12-01');
  });

  test('actualiza varios campos y recorta los valores', () => {
    const updated = updateStore(createStore(validStore()), {
      name: '  Tienda Norte  ',
      website: '  https://norte.mx  ',
    });

    expect(updated.name).toBe('Tienda Norte');
    expect(updated.website).toBe('https://norte.mx');
  });

  test('conserva el valor actual al omitir o pasar undefined', () => {
    const original = createStore(validStore());
    const updated = updateStore(original, {
      website: undefined,
      phone: undefined,
    });

    expect(updated).toEqual(original);
    expect(updated).not.toBe(original);
  });

  test('borra los opcionales al pasar cadenas vacías o de espacios', () => {
    const original = createStore(validStore());
    const updated = updateStore(original, {
      website: '',
      phone: '   ',
      email: '',
      address: '   ',
    });

    expect(updated.website).toBeUndefined();
    expect(updated.phone).toBeUndefined();
    expect(updated.email).toBeUndefined();
    expect(updated.address).toBeUndefined();
    expect(updated.name).toBe(original.name);
  });

  test.each(['', '   '])(
    "lanza DomainValidationError si el cambio de 'name' es '%p'",
    (name) => {
      expectDomainValidation('name', () =>
        updateStore(createStore(validStore()), { name }),
      );
    },
  );

  test('no muta la tienda original', () => {
    const original = createStore(validStore());
    const updated = updateStore(original, {
      name: '  Tienda Norte  ',
      website: '',
      phone: '+52 55 8765 4321',
    });

    expect(updated).not.toBe(original);
    expect(original.name).toBe('Tienda Centro');
    expect(original.website).toBe('https://tiendacentro.mx');
    expect(original.phone).toBe('+52 55 1234 5678');
  });
});
