import type { Clock } from '../domain/services/clock';
import { assertIsoDate, type IsoDate } from '../domain/value-objects/iso-date.vo';

/**
 * `Clock` real (SPEC 12): devuelve la fecha calendario del dispositivo.
 *
 * Se lee del reloj local (año, mes y día en el huso horario del
 * dispositivo, no en UTC): «hoy» es el día que ve el usuario. El formato
 * y la validez calendario se garantizan con `assertIsoDate`, que
 * propaga un `DomainValidationError` en lugar de persistir una fecha
 * corrupta.
 */
export class SystemClock implements Clock {
  today(): IsoDate {
    const now = new Date();
    const today = [
      String(now.getFullYear()).padStart(4, '0'),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');

    assertIsoDate(today, 'today');
    return today;
  }
}
