import {
  buildWarrantyRemindersPlan,
  calculateReminderFireAt,
  cancelReminder,
  createReminder,
  markReminderAsSent,
  type ReminderInput,
  type WarrantyRemindersPlanInput,
} from '../../../../src/reminders/domain/entities/reminder.entity';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/** Fecha de fin de la garantía asociada (fixture local de la suite). */
const WARRANTY_END_DATE = '2027-11-15';

/** Datos base válidos: offset de 30 días antes del fin de garantía. */
function validReminderInput(): ReminderInput {
  return {
    id: 'reminder-1',
    warrantyId: 'warranty-1',
    offsetDays: 30,
    notificationId: 'notif-777',
    status: 'scheduled',
    createdAt: '2026-12-01',
  };
}

/**
 * Verifica que `build` lanza un `DomainValidationError` con el `field`
 * esperado. Falla de forma clara si no se lanza nada o el campo no coincide.
 */
function expectDomainValidation(field: string, build: () => unknown): void {
  let thrown: unknown;
  let didThrow = false;
  try {
    build();
  } catch (error) {
    didThrow = true;
    thrown = error;
  }

  if (!didThrow) {
    throw new Error(`Se esperaba DomainValidationError con field='${field}'.`);
  }

  expect(thrown).toBeInstanceOf(DomainValidationError);
  expect((thrown as DomainValidationError).field).toBe(field);
}

describe('calculateReminderFireAt', () => {
  test('resta días enteros a la fecha de fin de la garantía', () => {
    expect(calculateReminderFireAt('2027-11-15', 30)).toBe('2027-10-16');
    expect(calculateReminderFireAt('2027-11-15', 1)).toBe('2027-11-14');
  });

  test('cruza el final de mes y de año correctamente', () => {
    expect(calculateReminderFireAt('2026-03-01', 1)).toBe('2026-02-28');
    expect(calculateReminderFireAt('2024-03-01', 1)).toBe('2024-02-29');
    expect(calculateReminderFireAt('2027-01-15', 20)).toBe('2026-12-26');
  });

  test('lanza DomainValidationError si la fecha no es válida', () => {
    expectDomainValidation('date', () =>
      calculateReminderFireAt('2026-02-30', 5),
    );
  });

  test('lanza DomainValidationError si los días no son enteros', () => {
    expectDomainValidation('days', () =>
      calculateReminderFireAt('2027-11-15', 1.5),
    );
  });
});

describe('createReminder', () => {
  test('crea un recordatorio válido calculando fireAt automáticamente', () => {
    const input = validReminderInput();
    const reminder = createReminder(input, WARRANTY_END_DATE);

    expect(reminder.fireAt).toBe('2027-10-16');
    expect(reminder.id).toBe('reminder-1');
    expect(reminder.warrantyId).toBe('warranty-1');
    expect(reminder.offsetDays).toBe(30);
    expect(reminder.notificationId).toBe('notif-777');
    expect(reminder.status).toBe('scheduled');
    expect(reminder.createdAt).toBe('2026-12-01');
    expect(reminder).not.toBe(input);
  });

  test('acepta el offset mínimo 1 disparando un día antes del fin', () => {
    const reminder = createReminder(
      { ...validReminderInput(), offsetDays: 1 },
      WARRANTY_END_DATE,
    );

    expect(reminder.fireAt).toBe('2027-11-14');
  });

  test.each([0, -1, 12.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'lanza DomainValidationError para offsetDays=%p',
    (offsetDays) => {
      expectDomainValidation('offsetDays', () =>
        createReminder({ ...validReminderInput(), offsetDays }, WARRANTY_END_DATE),
      );
    },
  );
});

describe('cancelReminder', () => {
  test('marca el recordatorio como cancelled devolviendo una copia', () => {
    const reminder = createReminder(validReminderInput(), WARRANTY_END_DATE);
    const cancelled = cancelReminder(reminder);

    expect(cancelled.status).toBe('cancelled');
    expect(cancelled).not.toBe(reminder);
    expect(cancelled).toEqual({ ...reminder, status: 'cancelled' });
    expect(reminder.status).toBe('scheduled');
  });

  test('puede cancelar un recordatorio ya enviado', () => {
    const sent = markReminderAsSent(
      createReminder(validReminderInput(), WARRANTY_END_DATE),
    );
    const cancelled = cancelReminder(sent);

    expect(cancelled.status).toBe('cancelled');
  });
});

describe('markReminderAsSent', () => {
  test('marca el recordatorio como sent devolviendo una copia', () => {
    const reminder = createReminder(validReminderInput(), WARRANTY_END_DATE);
    const sent = markReminderAsSent(reminder);

    expect(sent.status).toBe('sent');
    expect(sent).not.toBe(reminder);
    expect(sent).toEqual({ ...reminder, status: 'sent' });
    expect(reminder.status).toBe('scheduled');
  });

  test('conserva fireAt y el resto de campos en ambas transiciones', () => {
    const reminder = createReminder(validReminderInput(), WARRANTY_END_DATE);
    const cancelled = cancelReminder(reminder);
    const sent = markReminderAsSent(reminder);

    for (const transitioned of [cancelled, sent]) {
      expect(transitioned.fireAt).toBe('2027-10-16');
      expect(transitioned.offsetDays).toBe(30);
      expect(transitioned.warrantyId).toBe('warranty-1');
      expect(transitioned.notificationId).toBe('notif-777');
      expect(transitioned.createdAt).toBe('2026-12-01');
    }
  });
});

describe('buildWarrantyRemindersPlan', () => {
  /** Entrada base: fin '2027-11-15', hoy '2026-12-01', offsets 30 y 7. */
  function planInput(
    overrides: Partial<WarrantyRemindersPlanInput> = {},
  ): WarrantyRemindersPlanInput {
    return {
      warrantyId: 'warranty-1',
      warrantyEndDate: WARRANTY_END_DATE,
      reminderOffsetsDays: [30, 7],
      today: '2026-12-01',
      createdAt: '2026-12-01',
      ...overrides,
    };
  }

  test('construye el plan completo, sin id ni notificationId, cuando todos los fireAt son futuros', () => {
    const plan = buildWarrantyRemindersPlan(planInput());

    expect(plan).toStrictEqual([
      {
        warrantyId: 'warranty-1',
        offsetDays: 30,
        fireAt: '2027-10-16',
        status: 'scheduled',
        createdAt: '2026-12-01',
      },
      {
        warrantyId: 'warranty-1',
        offsetDays: 7,
        fireAt: '2027-11-08',
        status: 'scheduled',
        createdAt: '2026-12-01',
      },
    ]);
  });

  test('conserva el orden de reminderOffsetsDays aunque no esté ordenado', () => {
    const plan = buildWarrantyRemindersPlan(
      planInput({ reminderOffsetsDays: [7, 60, 30] }),
    );

    expect(plan.map((planned) => planned.offsetDays)).toEqual([7, 60, 30]);
    expect(plan.map((planned) => planned.fireAt)).toEqual([
      '2027-11-08',
      '2027-09-16',
      '2027-10-16',
    ]);
  });

  test('excluye los fireAt pasados o iguales a today y conserva los futuros', () => {
    // today '2027-10-16': offset 45 → fireAt '2027-10-01' (pasado);
    // offset 30 → fireAt '2027-10-16' (presente, == today); offset 20 → futuro.
    const plan = buildWarrantyRemindersPlan(
      planInput({ today: '2027-10-16', reminderOffsetsDays: [45, 30, 20] }),
    );

    expect(plan.map((planned) => planned.offsetDays)).toEqual([20]);
    expect(plan[0]?.fireAt).toBe('2027-10-26');
  });

  test('devuelve un plan vacío si todos los fireAt son pasados o presentes', () => {
    const plan = buildWarrantyRemindersPlan(
      planInput({ today: '2027-11-15', reminderOffsetsDays: [30, 7, 1] }),
    );

    expect(plan).toEqual([]);
  });

  test('devuelve un plan vacío para una lista de offsets vacía', () => {
    const plan = buildWarrantyRemindersPlan(
      planInput({ reminderOffsetsDays: [] }),
    );

    expect(plan).toEqual([]);
  });

  test.each([0, -1, 12.5, Number.NaN])(
    'lanza DomainValidationError para el offset inválido %p',
    (offsetDays) => {
      expectDomainValidation('offsetDays', () =>
        buildWarrantyRemindersPlan(
          planInput({ reminderOffsetsDays: [30, offsetDays, 7] }),
        ),
      );
    },
  );

  test('no muta la lista de offsets de entrada', () => {
    const offsets = [7, 60, 30];
    const input = planInput({ reminderOffsetsDays: offsets });
    buildWarrantyRemindersPlan(input);

    expect(offsets).toEqual([7, 60, 30]);
    expect(input.reminderOffsetsDays).toEqual([7, 60, 30]);
  });
});
