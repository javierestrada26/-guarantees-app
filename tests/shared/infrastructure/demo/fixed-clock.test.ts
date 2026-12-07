import {
  DEMO_TODAY,
  FixedClock,
} from '../../../../src/shared/infrastructure/demo/fixed-clock';
import type { Clock } from '../../../../src/shared/domain/services/clock';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

describe('FixedClock', () => {
  test('today() devuelve siempre la fecha fija', () => {
    const clock: Clock = new FixedClock('2026-11-19');

    expect(clock.today()).toBe('2026-11-19');
    expect(clock.today()).toBe('2026-11-19');
  });

  test('usa DEMO_TODAY (2026-11-19) por defecto', () => {
    const clock: Clock = new FixedClock();

    expect(DEMO_TODAY).toBe('2026-11-19');
    expect(clock.today()).toBe(DEMO_TODAY);
  });

  test('rechaza fechas inválidas con DomainValidationError', () => {
    let thrown: unknown;
    try {
      new FixedClock('2026-02-30');
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(DomainValidationError);
    expect((thrown as DomainValidationError).field).toBe('date');
  });
});
