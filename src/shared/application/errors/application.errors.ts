/**
 * Errores base de la capa de aplicación.
 *
 * Señalizan resultados de una operación de aplicación que no puede
 * continuar con el estado actual de los datos (ausencias que bloquean un
 * comando, conflictos con entidades en uso o protegidas). No sustituyen a
 * `DomainValidationError`: las invariantes de las entidades las siguen
 * lanzando sus factorías y aquí se propagan sin envolver.
 *
 * No dependen de ninguna capa externa (sin react, react-native, expo-* ni
 * infraestructura).
 */

/**
 * Clase base para cualquier error producido por un caso de uso.
 */
export class ApplicationError extends Error {
  constructor(message: string) {
    super(message);
    // Conserva el nombre real de la subclase ("NotFoundError", …)
    // incluso cuando el código se transpila a un target anterior a ES6.
    this.name = new.target.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Lanzado cuando un comando necesita una entidad que no existe (la consulta
 * representa la ausencia con `null`; el comando no puede continuar).
 */
export class NotFoundError extends ApplicationError {
  /** Nombre de la entidad ausente (ej. 'Category', 'Store'). */
  readonly entity: string;

  /** Identificador buscado y no encontrado. */
  readonly id: string;

  constructor(entity: string, id: string) {
    super(`No se encontró ${entity} con id '${id}'.`);
    this.entity = entity;
    this.id = id;
  }
}

/**
 * Lanzado cuando la operación es incompatible con el estado actual:
 * categorías del sistema (solo modificables por semillas), categorías o
 * tiendas con productos asociados, o fechas de compra que dejarían
 * inválidas garantías existentes.
 */
export class ConflictError extends ApplicationError {}

/**
 * Lanzado por la lectura de recibos (SPEC 13) cuando el extractor de
 * texto falla —permiso denegado, imagen ilegible, motor OCR caído—.
 * Traduce el error técnico del adaptador para que no cruce a la UI sin
 * envolver: quien lo recibe nunca bloquea el ingreso manual.
 */
export class ReceiptReadingError extends ApplicationError {}

/**
 * Lanzado por la restauración de respaldos (SPEC 13) cuando el archivo
 * no es un respaldo válido: vacío, JSON ilegible, versión distinta o
 * alguna entidad inválida. La UI lo muestra tal cual.
 */
export class BackupFileInvalidError extends ApplicationError {}
