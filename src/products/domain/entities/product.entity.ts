import { DomainValidationError } from '../../../shared/domain/errors/domain.errors';
import { assertIsoDate, type IsoDate } from '../../../shared/domain/value-objects/iso-date.vo';
import { createMoney, type Money } from '../../../shared/domain/value-objects/money.vo';

/**
 * Producto comprado por el usuario (raíz de su agregado: garantías,
 * reclamaciones y adjuntos cuelgan de él).
 */
export interface Product {
  readonly id: string;
  readonly name: string;
  readonly brand?: string;
  readonly model?: string;
  readonly serialNumber?: string;
  readonly categoryId: string;
  readonly storeId?: string;
  readonly purchaseDate: IsoDate;
  readonly purchasePrice?: Money;
  readonly imageUri?: string;
  readonly notes?: string;
  readonly createdAt: IsoDate;
  readonly updatedAt: IsoDate;
}

/**
 * Campos de `Product` modificables tras su creación. `id` y `createdAt` son
 * inmutables; `updatedAt` la fija el caso de uso con el `Clock`.
 */
export type ProductUpdatableFields =
  | 'name'
  | 'brand'
  | 'model'
  | 'serialNumber'
  | 'categoryId'
  | 'storeId'
  | 'purchaseDate'
  | 'purchasePrice'
  | 'imageUri'
  | 'notes'
  | 'updatedAt';

/** Cambios parciales aplicables con `updateProduct`. */
export type ProductChanges = Partial<Pick<Product, ProductUpdatableFields>>;

/**
 * Normaliza un campo opcional: recorta espacios y convierte las cadenas
 * vacías (o solo espacios) en `undefined`.
 */
function normalizeOptionalString(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Revalida un `Money` ya construido con la factoría canónica. Necesario al
 * reconstruir entidades desde persistencia, donde los tipos de TypeScript
 * no existen en runtime.
 */
function revalidateMoney(money: Money | undefined): Money | undefined {
  return money === undefined
    ? undefined
    : createMoney(money.amountCents, money.currency);
}

/**
 * Factoría de `Product`. Valida:
 * - `name` no vacío (tras recortar espacios).
 * - `categoryId` no vacío.
 * - `purchaseDate` como fecha ISO 'YYYY-MM-DD' válida.
 * - `purchasePrice` mediante `createMoney` (entero >= 0, moneda soportada).
 *
 * Los campos opcionales de texto se normalizan (recorte y '' -> undefined),
 * igual que en `Store`, para no persistir nunca cadenas vacías.
 */
export function createProduct(product: Product): Product {
  const name = product.name.trim();
  if (name.length === 0) {
    throw new DomainValidationError("'name' no puede estar vacío.", 'name');
  }

  const categoryId = product.categoryId.trim();
  if (categoryId.length === 0) {
    throw new DomainValidationError("'categoryId' no puede estar vacío.", 'categoryId');
  }

  assertIsoDate(product.purchaseDate, 'purchaseDate');

  return {
    id: product.id,
    name,
    brand: normalizeOptionalString(product.brand),
    model: normalizeOptionalString(product.model),
    serialNumber: normalizeOptionalString(product.serialNumber),
    categoryId,
    storeId: normalizeOptionalString(product.storeId),
    purchaseDate: product.purchaseDate,
    purchasePrice: revalidateMoney(product.purchasePrice),
    imageUri: normalizeOptionalString(product.imageUri),
    notes: normalizeOptionalString(product.notes),
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

/**
 * Devuelve un nuevo `Product` aplicando `changes` sobre `product`
 * (inmutabilidad: no muta el original). La validación y normalización se
 * delegan en `createProduct`.
 *
 * Contrato de los cambios:
 * - Campos obligatorios (`name`, `categoryId`, `purchaseDate`): omitirlos
 *   conserva el valor actual; pasar un valor inválido lanza
 *   `DomainValidationError`.
 * - Campos opcionales de texto: omitirlos (o `undefined`) conserva el valor;
 *   una cadena con contenido la establece (recortada); una cadena vacía o de
 *   espacios la BORRA.
 * - `purchasePrice` (objeto): omitirla conserva el valor; pasar un `Money` la
 *   establece (revalidado con `createMoney`); pasarla explícitamente como
 *   `undefined` la BORRA.
 */
export function updateProduct(
  product: Product,
  changes: ProductChanges,
): Product {
  return createProduct({
    id: product.id,
    name: changes.name ?? product.name,
    brand:
      changes.brand === undefined
        ? product.brand
        : normalizeOptionalString(changes.brand),
    model:
      changes.model === undefined
        ? product.model
        : normalizeOptionalString(changes.model),
    serialNumber:
      changes.serialNumber === undefined
        ? product.serialNumber
        : normalizeOptionalString(changes.serialNumber),
    categoryId: changes.categoryId ?? product.categoryId,
    storeId:
      changes.storeId === undefined
        ? product.storeId
        : normalizeOptionalString(changes.storeId),
    purchaseDate: changes.purchaseDate ?? product.purchaseDate,
    purchasePrice:
      'purchasePrice' in changes
        ? revalidateMoney(changes.purchasePrice)
        : product.purchasePrice,
    imageUri:
      changes.imageUri === undefined
        ? product.imageUri
        : normalizeOptionalString(changes.imageUri),
    notes:
      changes.notes === undefined
        ? product.notes
        : normalizeOptionalString(changes.notes),
    createdAt: product.createdAt,
    updatedAt: changes.updatedAt ?? product.updatedAt,
  });
}
