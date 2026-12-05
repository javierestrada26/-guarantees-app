import {
  createCategory,
  type Category,
} from '../../../../src/categories/domain/entities/category.entity';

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

describe('createCategory', () => {
  test('crea una categoría válida devolviendo sus valores', () => {
    const category = createCategory(validCategory());

    expect(category).toEqual(validCategory());
  });
});
