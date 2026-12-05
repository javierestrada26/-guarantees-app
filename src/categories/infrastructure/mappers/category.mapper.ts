import {
  createCategory,
  type Category,
} from '../../domain/entities/category.entity';

/**
 * Fila de la tabla `categories` tal como se almacena en SQLite.
 *
 * Las columnas usan `snake_case`; el dominio conserva su `camelCase`.
 * `is_system` es `INTEGER 0 | 1` (verificado por el `CHECK` de la tabla)
 * y `created_at` es un `TEXT` con formato `YYYY-MM-DD`.
 */
export interface CategoryRow {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly color: string;
  readonly default_warranty_months: number;
  readonly is_system: number;
  readonly created_at: string;
}

/**
 * Convierte una fila de `categories` en una entidad de dominio.
 *
 * La rehidratación pasa por `createCategory`, que valida las invariantes
 * en runtime (los tipos de TypeScript no validan datos persistidos).
 * Si la fila está corrupta, el `DomainValidationError` de la factoría
 * se propaga sin envolver.
 */
export function toCategory(row: CategoryRow): Category {
  return createCategory({
    id: row.id,
    name: row.name,
    icon: row.icon,
    color: row.color,
    defaultWarrantyMonths: row.default_warranty_months,
    isSystem: row.is_system === 1,
    createdAt: row.created_at,
  });
}

/**
 * Convierte una entidad de dominio en una fila de `categories`.
 *
 * `isSystem` pasa de `boolean` a `INTEGER` (`1` o `0`) y las fechas se
 * persisten como `TEXT` sin alterar su formato `YYYY-MM-DD`.
 */
export function toCategoryRow(category: Category): CategoryRow {
  return {
    id: category.id,
    name: category.name,
    icon: category.icon,
    color: category.color,
    default_warranty_months: category.defaultWarrantyMonths,
    is_system: category.isSystem ? 1 : 0,
    created_at: category.createdAt,
  };
}
