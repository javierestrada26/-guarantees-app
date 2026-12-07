/**
 * Puerto de servicios de dominio: fuente de identidad de las entidades.
 *
 * Los casos de uso generan los `id` mediante este puerto para no depender de
 * una estrategia concreta (UUID v4, nanoid, ...) ni de librerías externas.
 */
export interface IdGenerator {
  /** Devuelve un identificador único como cadena. */
  generate(): string;
}
