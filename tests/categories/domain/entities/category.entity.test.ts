import {
  createCategory,
  SYSTEM_CATEGORY_SEEDS,
  type Category,
} from '../../../../src/categories/domain/entities/category.entity';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/** Datos base válidos; cada prueba los clona o ajusta lo que necesita. */
function validCategory(): Category {
  return {
    id: 'category-user-herramientas',
    name: 'Herramientas',
    icon: 'wrench.and.screwdriver',
    color: '#FF9500',
    defaultWarrantyMonths: 12,
    isSystem: false,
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

describe('createCategory', () => {
  test('crea una categoría válida devolviendo sus valores', () => {
    const category = createCategory(validCategory());

    expect(category).toEqual(validCategory());
  });

  describe("'name'", () => {
    test("lanza DomainValidationError si 'name' está vacío", () => {
      expectDomainValidation('name', () =>
        createCategory({ ...validCategory(), name: '' }),
      );
    });

    test("lanza DomainValidationError si 'name' solo tiene espacios", () => {
      expectDomainValidation('name', () =>
        createCategory({ ...validCategory(), name: '   ' }),
      );
    });

    test('acepta un nombre rodeado de espacios y conserva el valor', () => {
      const category = createCategory({
        ...validCategory(),
        name: '  Herramientas  ',
      });

      expect(category.name).toBe('  Herramientas  ');
    });
  });

  describe("'color'", () => {
    test.each(['red', 'FF9500', '#FF950', '#FF95000', '#GG9500', ''])(
      "lanza DomainValidationError para el color inválido '%p'",
      (color) => {
        expectDomainValidation('color', () =>
          createCategory({ ...validCategory(), color }),
        );
      },
    );

    test.each(['#5856D6', '#5856d6', '#34C759', '#007AFF'])(
      "acepta el color válido '%p'",
      (color) => {
        expect(() =>
          createCategory({ ...validCategory(), color }),
        ).not.toThrow();
      },
    );
  });

  describe("'defaultWarrantyMonths'", () => {
    test.each([1, 240])('acepta el límite válido %p', (months) => {
      expect(() =>
        createCategory({ ...validCategory(), defaultWarrantyMonths: months }),
      ).not.toThrow();
    });

    test.each([0, -1, 241, 12.5, Number.NaN, Number.POSITIVE_INFINITY])(
      'lanza DomainValidationError para el valor inválido %p',
      (months) => {
        expectDomainValidation('defaultWarrantyMonths', () =>
          createCategory({ ...validCategory(), defaultWarrantyMonths: months }),
        );
      },
    );
  });
});

describe('SYSTEM_CATEGORY_SEEDS', () => {
  test('contiene exactamente las cuatro categorías semilla con ids deterministas', () => {
    expect(SYSTEM_CATEGORY_SEEDS.map((seed) => [seed.id, seed.name])).toEqual([
      ['category-system-electronica', 'Electrónica'],
      ['category-system-hogar', 'Hogar'],
      ['category-system-electrodomesticos', 'Electrodomésticos'],
      ['category-system-vehiculos', 'Vehículos'],
    ]);
  });

  test('todas las semillas son del sistema y comparten fecha de creación', () => {
    expect(SYSTEM_CATEGORY_SEEDS).toHaveLength(4);
    expect(
      SYSTEM_CATEGORY_SEEDS.every(
        (seed) => seed.isSystem && seed.createdAt === '2026-01-01',
      ),
    ).toBe(true);
  });

  test('cada semilla cumple las invariantes de createCategory', () => {
    for (const seed of SYSTEM_CATEGORY_SEEDS) {
      expect(() => createCategory({ ...seed })).not.toThrow();
    }
  });
});
