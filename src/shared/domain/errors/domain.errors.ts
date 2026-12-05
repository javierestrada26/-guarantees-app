/**
 * Errores base del núcleo de dominio.
 *
 * Señalizan violaciones de invariantes de negocio y no dependen de ninguna
 * capa externa (sin react, react-native, expo-* ni infraestructura).
 */

/**
 * Clase base para cualquier violación de una regla de negocio del dominio.
 */
export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    // Conserva el nombre real de la subclase ("DomainValidationError", …)
    // incluso cuando el código se transpila a un target anterior a ES6.
    this.name = new.target.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Lanzado cuando una entidad o value object viola una de sus invariantes
 * (por ejemplo: `durationMonths` fuera del rango 1–240).
 */
export class DomainValidationError extends DomainError {
  /** Identificador opcional del campo o valor que incumple la invariante. */
  readonly field?: string;

  constructor(message: string, field?: string) {
    super(message);
    this.field = field;
  }
}
