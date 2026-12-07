import type { Clock } from '../../domain/services/clock';
import { assertIsoDate, type IsoDate } from '../../domain/value-objects/iso-date.vo';

/** Fecha del prototipo con la que se siembran los datos demo (SPEC 11). */
export const DEMO_TODAY: IsoDate = '2026-11-19';

/**
 * `Clock` fijo para la demo (SPEC 11): todos los cálculos derivados
 * (estados de garantía, vencimientos, recordatorios) se evalúan contra la
 * misma fecha del prototipo, sin depender del reloj del dispositivo.
 */
export class FixedClock implements Clock {
  private readonly date: IsoDate;

  constructor(date: IsoDate = DEMO_TODAY) {
    assertIsoDate(date, 'date');
    this.date = date;
  }

  today(): IsoDate {
    return this.date;
  }
}
