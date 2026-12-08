import { SystemClock } from '../../../src/shared/infrastructure/system-clock';
import type { Clock } from '../../../src/shared/domain/services/clock';
import { isValidIsoDate } from '../../../src/shared/domain/value-objects/iso-date.vo';

describe('SystemClock', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  test('today() devuelve la fecha calendario del dispositivo en formato ISO', () => {
    const clock: Clock = new SystemClock();
    const now = new Date();
    const expected = [
      String(now.getFullYear()).padStart(4, '0'),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');

    const today = clock.today();

    expect(today).toBe(expected);
    expect(isValidIsoDate(today)).toBe(true);
  });

  test('sigue el reloj del dispositivo: refleja la fecha fijada y avanza con ella', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 10, 19, 15, 30)); // 19 de noviembre de 2026, hora local
    const clock = new SystemClock();

    expect(clock.today()).toBe('2026-11-19');
    expect(clock.today()).toBe('2026-11-19'); // estable dentro del mismo día

    jest.setSystemTime(new Date(2026, 10, 20, 0, 5)); // medianoche del día siguiente
    expect(clock.today()).toBe('2026-11-20');
  });

  test('completa componentes con cero a la izquierda', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 2, 7, 8, 0)); // 7 de marzo de 2026
    const clock = new SystemClock();

    expect(clock.today()).toBe('2026-03-07');
  });
});
