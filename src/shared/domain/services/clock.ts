import type { IsoDate } from '../value-objects/iso-date.vo';

/**
 * Puerto de servicios de dominio: fuente de la fecha del sistema.
 *
 * Los casos de uso lo usan para fijar `createdAt`/`updatedAt` y para
 * calcular estados derivados. Su implementación concreta (reloj del
 * dispositivo) vive fuera del dominio y se inyecta en el composition root.
 */
export interface Clock {
  /** Fecha calendario actual en formato ISO 'YYYY-MM-DD'. */
  today(): IsoDate;
}
