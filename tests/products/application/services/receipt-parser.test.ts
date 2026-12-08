import { parseReceiptText } from '../../../../src/products/application/services/receipt-parser';

/**
 * Suite del parser puro de recibos (SPEC 13).
 *
 * Los tres recibos del prototipo —FALABELLA, PARIS y SODIMAC—, los
 * casos sin fecha y sin total, el texto vacío y las variantes de
 * formato que el spec exige aceptar.
 */

const FALABELLA_TEXT = [
  'FALABELLA',
  'Santiago',
  '2026-11-18',
  'Hervidor Oster',
  'TOTAL 34.990',
].join('\n');

const PARIS_TEXT = [
  'PARIS',
  'Boleta Electronica N 45231',
  '12/11/2026',
  'Smart TV 55"',
  'TOTAL: $429.990',
].join('\n');

const SODIMAC_TEXT = [
  'SODIMAC',
  '30-10-2026',
  'Aspiradora',
  'Total 119990',
].join('\n');

describe('parseReceiptText', () => {
  test('FALABELLA: detecta tienda, fecha ISO y total con miles', () => {
    const result = parseReceiptText(FALABELLA_TEXT, 'CLP');

    expect(result.storeName).toBe('FALABELLA');
    expect(result.purchaseDate).toBe('2026-11-18');
    expect(result.total).toEqual({ amountCents: 3_499_000, currency: 'CLP' });
  });

  test('PARIS: detecta fecha DD/MM/YYYY y total con etiqueta y $', () => {
    const result = parseReceiptText(PARIS_TEXT, 'CLP');

    expect(result.storeName).toBe('PARIS');
    expect(result.purchaseDate).toBe('2026-11-12');
    expect(result.total).toEqual({ amountCents: 42_999_000, currency: 'CLP' });
  });

  test('SODIMAC: detecta fecha DD-MM-YYYY y total entero sin separadores', () => {
    const result = parseReceiptText(SODIMAC_TEXT, 'CLP');

    expect(result.storeName).toBe('SODIMAC');
    expect(result.purchaseDate).toBe('2026-10-30');
    expect(result.total).toEqual({ amountCents: 11_999_000, currency: 'CLP' });
  });

  test('recibo sin fecha: devuelve la fecha como undefined, el resto presente', () => {
    const result = parseReceiptText(
      ['SODIMAC', 'Aspiradora', 'TOTAL 119.990'].join('\n'),
      'CLP',
    );

    expect(result.storeName).toBe('SODIMAC');
    expect(result.purchaseDate).toBeUndefined();
    expect(result.total).toEqual({ amountCents: 11_999_000, currency: 'CLP' });
  });

  test('recibo sin total: devuelve el total como undefined, el resto presente', () => {
    const result = parseReceiptText(
      ['FALABELLA', '18/11/2026', 'Hervidor Oster'].join('\n'),
      'CLP',
    );

    expect(result.storeName).toBe('FALABELLA');
    expect(result.purchaseDate).toBe('2026-11-18');
    expect(result.total).toBeUndefined();
  });

  test('texto vacío: todos los campos undefined y sin lanzar error', () => {
    expect(parseReceiptText('', 'CLP')).toEqual({});
    expect(parseReceiptText('   \n  \n ', 'CLP')).toEqual({});
  });

  test('la última línea con TOTAL gana sobre SUBTOTAL', () => {
    const result = parseReceiptText(
      ['TIENDA TEST', 'SUBTOTAL 10.000', 'TOTAL 34.990'].join('\n'),
      'CLP',
    );

    expect(result.total).toEqual({ amountCents: 3_499_000, currency: 'CLP' });
  });

  test('sin etiqueta TOTAL: la última cantidad de la última línea con cantidades', () => {
    const result = parseReceiptText(
      ['MINIMARKET', '2 x Pan 1.500', '3.000'].join('\n'),
      'CLP',
    );

    expect(result.total).toEqual({ amountCents: 300_000, currency: 'CLP' });
  });

  test('las fechas no cuentan como cantidades en la línea del total', () => {
    const result = parseReceiptText(
      ['TIENDA TEST', '18/11/2026 TOTAL 429.990'].join('\n'),
      'CLP',
    );

    expect(result.total).toEqual({ amountCents: 42_999_000, currency: 'CLP' });
    expect(result.purchaseDate).toBe('2026-11-18');
  });

  test('fecha imposible se descarta y el escaneo continúa', () => {
    const result = parseReceiptText(
      ['TIENDA TEST', '32/13/2026', '15-11-2026', 'TOTAL 1.000'].join('\n'),
      'CLP',
    );

    expect(result.purchaseDate).toBe('2026-11-15');
  });

  test('total con centavos: los convierte a la unidad menor de Money', () => {
    const result = parseReceiptText(['TIENDA TEST', 'TOTAL 34.990,50'].join('\n'), 'CLP');

    expect(result.total).toEqual({ amountCents: 3_499_050, currency: 'CLP' });
  });

  test('usa la moneda de Settings para el Money del total', () => {
    const result = parseReceiptText(['TIENDA TEST', 'TOTAL 1.234.567'].join('\n'), 'MXN');

    expect(result.total).toEqual({ amountCents: 123_456_700, currency: 'MXN' });
  });

  test('una línea puramente numérica no es un nombre de tienda', () => {
    const result = parseReceiptText(['45231', 'TIENDA TEST', 'TOTAL 1.000'].join('\n'), 'CLP');

    expect(result.storeName).toBe('TIENDA TEST');
  });
});
