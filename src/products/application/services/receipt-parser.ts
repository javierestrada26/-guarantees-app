import { isValidIsoDate, type IsoDate } from '@/shared/domain/value-objects/iso-date.vo';
import { createMoney, type CurrencyCode, type Money } from '@/shared/domain/value-objects/money.vo';

/**
 * Datos legibles de un recibo (SPEC 13). `undefined` en todo lo que no
 * se pudo leer: el parser nunca inventa datos ausentes.
 */
export interface ReceiptData {
  readonly storeName?: string;
  readonly purchaseDate?: IsoDate;
  readonly total?: Money;
}

/** Letras (con y sin acentos): descarta líneas puramente numéricas. */
const LETTER_PATTERN = /[A-Za-z\u00C0-\u024F]/;

/** Etiqueta de total: cubre 'TOTAL', 'Total' y 'TOTAL:'. */
const TOTAL_LABEL_PATTERN = /total/i;

/** Fecha ISO 'YYYY-MM-DD' dentro de una línea. */
const ISO_DATE_IN_LINE_PATTERN = /(\d{4})-(\d{1,2})-(\d{1,2})/;

/** Fecha 'DD/MM/YYYY' o 'DD-MM-YYYY' dentro de una línea. */
const DMY_DATE_IN_LINE_PATTERN = /(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})/;

/**
 * Cantidad monetaria: '34.990', '429.990' (miles), '34990' (entero) y
 * '34.990,50' (miles con centavos). El '$' se ignora: no altera los
 * dígitos.
 */
const MONEY_TOKEN_PATTERN = /\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?/g;

function pad2(value: string): string {
  return String(value).padStart(2, '0');
}

/** Quita las fechas de una línea para que no cuenten como cantidades. */
function stripDates(line: string): string {
  return line
    .replace(/\d{4}-\d{1,2}-\d{1,2}/g, ' ')
    .replace(/\d{1,2}[/\-]\d{1,2}[/\-]\d{4}/g, ' ');
}

/** Todas las cantidades monetarias de una línea, sin las fechas. */
function matchAmounts(line: string): readonly string[] {
  return [...stripDates(line).matchAll(MONEY_TOKEN_PATTERN)].map((match) => match[0]);
}

/** Convierte '429.990' (o '34990', '34.990,50') a centavos. */
function amountToCents(raw: string): number | null {
  const cleaned = raw.replace(/[$\s]/g, '');

  // Grupos de miles: '429.990', '1.234.567', con centavos opcionales.
  const thousands = /^(\d{1,3}(?:[.,]\d{3})+)(?:[.,](\d{1,2}))?$/.exec(cleaned);
  if (thousands !== null) {
    const pesos = Number(thousands[1].replace(/[.,]/g, ''));
    const centavos = thousands[2] !== undefined ? Number(thousands[2]) : 0;
    return pesos * 100 + centavos;
  }

  // Entero simple con centavos opcionales: '34990', '34,50'.
  const plain = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(cleaned);
  if (plain !== null) {
    const pesos = Number(plain[1]);
    const centavos = plain[2] !== undefined ? Number(plain[2]) : 0;
    return pesos * 100 + centavos;
  }

  return null;
}

/**
 * Nombre de tienda: la primera línea con letras que no sea solo una
 * fecha o una cantidad. Los recibos imprimen la tienda al inicio.
 */
function parseStoreName(lines: readonly string[]): string | undefined {
  for (const line of lines) {
    const candidate = line.trim();
    if (candidate.length < 2 || candidate.length > 40) {
      continue;
    }
    if (!LETTER_PATTERN.test(candidate)) {
      continue;
    }
    const withoutNumbers = stripDates(candidate)
      .replace(MONEY_TOKEN_PATTERN, ' ')
      .trim();
    if (withoutNumbers.length === 0) {
      continue;
    }
    return candidate;
  }
  return undefined;
}

/**
 * Fecha de compra: el primer match válido en cualquier línea, en
 * cualquiera de los tres formatos aceptados por el spec. Las fechas
 * imposibles ('32/13/2026') se descartan y el escaneo continúa.
 */
function parsePurchaseDate(lines: readonly string[]): IsoDate | undefined {
  for (const line of lines) {
    const iso = ISO_DATE_IN_LINE_PATTERN.exec(line);
    if (iso !== null) {
      const candidate = `${iso[1]}-${pad2(iso[2])}-${pad2(iso[3])}`;
      if (isValidIsoDate(candidate)) {
        return candidate;
      }
    }
    const dmy = DMY_DATE_IN_LINE_PATTERN.exec(line);
    if (dmy !== null) {
      const candidate = `${dmy[3]}-${pad2(dmy[2])}-${pad2(dmy[1])}`;
      if (isValidIsoDate(candidate)) {
        return candidate;
      }
    }
  }
  return undefined;
}

/**
 * Total: la cantidad de la última línea con etiqueta TOTAL —el gran
 * total se imprime al final, después de cualquier SUBTOTAL— y, sin
 * etiqueta, la última cantidad de la última línea con cantidades
 * (regla del spec).
 */
function parseTotal(lines: readonly string[], currency: CurrencyCode): Money | undefined {
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index]!;
    if (!TOTAL_LABEL_PATTERN.test(line)) {
      continue;
    }
    const amounts = matchAmounts(line);
    if (amounts.length === 0) {
      continue;
    }
    const cents = amountToCents(amounts[0]!);
    if (cents !== null) {
      return createMoney(cents, currency);
    }
  }

  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const amounts = matchAmounts(lines[index]!);
    if (amounts.length === 0) {
      continue;
    }
    const cents = amountToCents(amounts[amounts.length - 1]!);
    if (cents !== null) {
      return createMoney(cents, currency);
    }
  }

  return undefined;
}

/**
 * Parser puro de recibos (SPEC 13).
 *
 * Convierte el texto crudo del OCR en los tres campos que el flujo de
 * alta puede rellenar. No lanza error por datos incompletos: cada campo
 * que no puede leer llega como `undefined` y el formulario manual sigue
 * disponible.
 */
export function parseReceiptText(text: string, currency: CurrencyCode): ReceiptData {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return {};
  }

  return {
    storeName: parseStoreName(lines),
    purchaseDate: parsePurchaseDate(lines),
    total: parseTotal(lines, currency),
  };
}
