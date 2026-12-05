import {
  SYSTEM_CATEGORY_SEEDS,
  type Category,
} from '../../../../src/categories/domain/entities/category.entity';
import {
  toCategory,
  toCategoryRow,
  type CategoryRow,
} from '../../../../src/categories/infrastructure/mappers/category.mapper';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/** Fila válida de una categoría creada por el usuario. */
function userRow(): CategoryRow {
  return {
    id: 'category-user-herramientas',
    name: 'Herramientas',
    icon: 'wrench.and.screwdriver',
    color: '#FF9500',
    default_warranty_months: 12,
    is_system: 0,
    created_at: '2026-12-01',
  };
}

/** Fila de una categoría del sistema, como la dejan las semillas. */
function systemRow(): CategoryRow {
  return {
    id: 'category-system-electronica',
    name: 'Electrónica',
    icon: 'tv',
    color: '#5856D6',
    default_warranty_months: 12,
    is_system: 1,
    created_at: '2026-01-01',
  };
}

/** Categoría de dominio equivalente a `userRow()`. */
const userCategory: Category = {
  id: 'category-user-herramientas',
  name: 'Herramientas',
  icon: 'wrench.and.screwdriver',
  color: '#FF9500',
  defaultWarrantyMonths: 12,
  isSystem: false,
  createdAt: '2026-12-01',
};

/** Categoría de dominio equivalente a `systemRow()`. */
const systemCategory: Category = {
  id: 'category-system-electronica',
  name: 'Electrónica',
  icon: 'tv',
  color: '#5856D6',
  defaultWarrantyMonths: 12,
  isSystem: true,
  createdAt: '2026-01-01',
};

describe('toCategory', () => {
  test('convierte una fila de usuario en una entidad de dominio', () => {
    expect(toCategory(userRow())).toEqual(userCategory);
  });

  test('convierte is_system = 1 en isSystem true', () => {
    expect(toCategory(systemRow())).toEqual(systemCategory);
    expect(toCategory(systemRow()).isSystem).toBe(true);
  });

  test('convierte is_system = 0 en isSystem false', () => {
    expect(toCategory(userRow()).isSystem).toBe(false);
  });

  test.each([
    ['name', { ...userRow(), name: '' }],
    ['color', { ...userRow(), color: 'FF9500' }],
    ['defaultWarrantyMonths', { ...userRow(), default_warranty_months: 300 }],
  ] as Array<[string, CategoryRow]>)(
    'propaga el DomainValidationError de la factoría en %p cuando la fila está corrupta',
    (field, row) => {
      let thrown: unknown;
      let didThrow = false;
      try {
        toCategory(row);
      } catch (error) {
        didThrow = true;
        thrown = error;
      }

      if (!didThrow) {
        throw new Error(
          `Se esperaba DomainValidationError con field='${field}'.`,
        );
      }

      expect(thrown).toBeInstanceOf(DomainValidationError);
      expect((thrown as DomainValidationError).field).toBe(field);
    },
  );
});

describe('toCategoryRow', () => {
  test('convierte una entidad de usuario en una fila snake_case con is_system = 0', () => {
    expect(toCategoryRow(userCategory)).toEqual(userRow());
  });

  test('convierte una semilla del sistema en una fila con is_system = 1', () => {
    const seed = SYSTEM_CATEGORY_SEEDS[0];
    expect(toCategoryRow(seed)).toEqual(systemRow());
  });
});

describe('recorrido bidireccional', () => {
  test.each([
    ['usuario', userRow()],
    ['sistema', systemRow()],
  ] as Array<[string, CategoryRow]>)(
    'conserva la fila original en fila → categoría → fila (%s)',
    (_kind, row) => {
      expect(toCategoryRow(toCategory(row))).toEqual(row);
    },
  );

  test('conserva la semilla original en categoría → fila → categoría', () => {
    const seed = SYSTEM_CATEGORY_SEEDS[0];
    expect(toCategory(toCategoryRow(seed))).toEqual(seed);
  });
});
