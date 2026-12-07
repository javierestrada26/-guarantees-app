import type { PurchaseFormFields } from '@/products/presentation/stores/purchase-form.store';
import type { IsoDate } from '@/shared/domain/value-objects/iso-date.vo';

/**
 * Validación del formulario de alta (SPEC 11): misma forma que el
 * prototipo, con el rango de meses de 1 a 120.
 *
 * El precio se lee como en el prototipo: solo dígitos, mayor que 0.
 */
export function validatePurchaseForm(
  fields: PurchaseFormFields,
  today: IsoDate,
): Partial<Record<keyof PurchaseFormFields, string>> {
  const errors: Partial<Record<keyof PurchaseFormFields, string>> = {};

  if (fields.productName.trim().length < 2) {
    errors.productName = 'Escribe el nombre del producto';
  }
  if (fields.storeName.trim().length === 0) {
    errors.storeName = 'Indica la tienda';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.purchaseDate)) {
    errors.purchaseDate = 'Fecha inválida';
  } else if (fields.purchaseDate > today) {
    errors.purchaseDate = 'La fecha no puede ser futura';
  }
  if (!Number(String(fields.price).replace(/\D/g, ''))) {
    errors.price = 'El precio debe ser mayor a 0';
  }
  if (fields.categoryId === null) {
    errors.categoryId = 'Elige una categoría';
  }
  if (!Number.isInteger(fields.months) || fields.months < 1 || fields.months > 120) {
    errors.months = 'Entre 1 y 120 meses';
  }

  return errors;
}
