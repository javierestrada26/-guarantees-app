/**
 * Código corto de categoría para las filas (SPEC 11): TEC, ELE, HOG, HER,
 * DEP y OTR. Es una derivación de presentación del nombre; la entidad no
 * guarda códigos.
 */
const CODES: Readonly<Record<string, string>> = {
  Tecnología: 'TEC',
  Electrodomésticos: 'ELE',
  Hogar: 'HOG',
  Herramientas: 'HER',
  Deportes: 'DEP',
  Otros: 'OTR',
};

export function getCategoryCode(categoryName: string): string {
  return CODES[categoryName] ?? 'OTR';
}
