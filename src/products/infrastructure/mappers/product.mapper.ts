import { DomainValidationError } from '../../../shared/domain/errors/domain.errors';
import {
  createMoney,
  type CurrencyCode,
  type Money,
} from '../../../shared/domain/value-objects/money.vo';
import {
  createProduct,
  type Product,
} from '../../domain/entities/product.entity';

/**
 * Fila de la tabla `products` tal como se almacena en SQLite.
 *
 * Las columnas usan `snake_case`; el dominio conserva su `camelCase`.
 * Los opcionales del dominio se persisten como `NULL` y las fechas como
 * `TEXT` `YYYY-MM-DD`. El `Money` del dominio se descompone en dos
 * columnas: una ausencia de precio es `NULL` en ambas.
 */
export interface ProductRow {
  readonly id: string;
  readonly name: string;
  readonly brand: string | null;
  readonly model: string | null;
  readonly serial_number: string | null;
  readonly category_id: string;
  readonly store_id: string | null;
  readonly purchase_date: string;
  readonly purchase_price_amount_cents: number | null;
  readonly purchase_price_currency: CurrencyCode | null;
  readonly image_uri: string | null;
  readonly notes: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

/**
 * Reconstruye el `Money` de `purchasePrice` desde sus dos columnas.
 *
 * - Ambas `NULL` → precio ausente (`undefined`).
 * - Ambas informadas → `createMoney`, que valida enteros >= 0 y monedas
 *   soportadas en runtime y propaga su `DomainValidationError`.
 * - Solo una informada → fila corrupta: `DomainValidationError` en el
 *   campo `purchasePrice` (el `CHECK` de la tabla ya impide escribirla,
 *   pero la lectura se protege igualmente).
 */
function toPurchasePrice(row: ProductRow): Money | undefined {
  const amountCents = row.purchase_price_amount_cents;
  const currency = row.purchase_price_currency;

  if (amountCents === null && currency === null) {
    return undefined;
  }
  if (amountCents === null || currency === null) {
    throw new DomainValidationError(
      `La fila de producto '${row.id}' tiene un precio parcialmente persistido ` +
        `(purchase_price_amount_cents=${amountCents}, purchase_price_currency=${currency}).`,
      'purchasePrice',
    );
  }

  return createMoney(amountCents, currency);
}

/**
 * Convierte una fila de `products` en una entidad de dominio.
 *
 * La rehidratación pasa por `createProduct`, que valida las invariantes
 * en runtime (los tipos de TypeScript no validan datos persistidos).
 * Si la fila está corrupta, el `DomainValidationError` de la factoría o
 * de la paridad del precio se propaga sin envolver.
 */
export function toProduct(row: ProductRow): Product {
  return createProduct({
    id: row.id,
    name: row.name,
    brand: row.brand ?? undefined,
    model: row.model ?? undefined,
    serialNumber: row.serial_number ?? undefined,
    categoryId: row.category_id,
    storeId: row.store_id ?? undefined,
    purchaseDate: row.purchase_date,
    purchasePrice: toPurchasePrice(row),
    imageUri: row.image_uri ?? undefined,
    notes: row.notes ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

/**
 * Convierte una entidad de dominio en una fila de `products`.
 *
 * `purchasePrice` se descompone en `purchase_price_amount_cents` y
 * `purchase_price_currency`; un precio ausente produce `NULL` en ambas.
 */
export function toProductRow(product: Product): ProductRow {
  return {
    id: product.id,
    name: product.name,
    brand: product.brand ?? null,
    model: product.model ?? null,
    serial_number: product.serialNumber ?? null,
    category_id: product.categoryId,
    store_id: product.storeId ?? null,
    purchase_date: product.purchaseDate,
    purchase_price_amount_cents: product.purchasePrice?.amountCents ?? null,
    purchase_price_currency: product.purchasePrice?.currency ?? null,
    image_uri: product.imageUri ?? null,
    notes: product.notes ?? null,
    created_at: product.createdAt,
    updated_at: product.updatedAt,
  };
}
