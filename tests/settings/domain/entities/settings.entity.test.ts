import {
  createSettings,
  DEFAULT_SETTINGS,
  updateSettings,
  type Settings,
  type Theme,
} from '../../../../src/settings/domain/entities/settings.entity';
import {
  SUPPORTED_CURRENCIES,
  type CurrencyCode,
} from '../../../../src/shared/domain/value-objects/money.vo';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';

/** Datos base válidos. */
function validSettings(): Settings {
  return {
    currency: 'MXN',
    locale: 'es-MX',
    reminderOffsetsDays: [7, 30, 90],
    notificationsEnabled: true,
    theme: 'system',
    expiringThresholdDays: 30,
    defaultWarrantyMonths: 12,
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

describe('DEFAULT_SETTINGS', () => {
  test('contiene los valores por defecto del prototipo', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      currency: 'CLP',
      locale: 'es-CL',
      reminderOffsetsDays: [30, 7],
      notificationsEnabled: true,
      theme: 'light',
      expiringThresholdDays: 30,
      defaultWarrantyMonths: 12,
    });
  });
});

describe('createSettings', () => {
  test('crea una configuración válida devolviendo una nueva instancia', () => {
    const input = validSettings();
    const settings = createSettings(input);

    expect(settings).toEqual(input);
    expect(settings).not.toBe(input);
  });

  test('recorta locale sin validar formato', () => {
    const settings = createSettings({ ...validSettings(), locale: '  es-MX  ' });

    expect(settings.locale).toBe('es-MX');
  });

  test.each(SUPPORTED_CURRENCIES)("acepta la moneda soportada '%p'", (currency) => {
    expect(() =>
      createSettings({ ...validSettings(), currency }),
    ).not.toThrow();
  });

  test.each(['GBP', 'mxn', ''] as unknown as CurrencyCode[])(
    "lanza DomainValidationError para la moneda '%p'",
    (currency) => {
      expectDomainValidation('currency', () =>
        createSettings({ ...validSettings(), currency }),
      );
    },
  );

  test.each(['system', 'light', 'dark'] as const)(
    "acepta el tema '%p'",
    (theme) => {
      expect(() => createSettings({ ...validSettings(), theme })).not.toThrow();
    },
  );

  test.each(['blue', ''] as unknown as Theme[])(
    "lanza DomainValidationError para el tema '%p'",
    (theme) => {
      expectDomainValidation('theme', () =>
        createSettings({ ...validSettings(), theme }),
      );
    },
  );

  test.each([0, 45])(
    'acepta el umbral de expiración entero %p (0 inclusive)',
    (expiringThresholdDays) => {
      expect(() =>
        createSettings({ ...validSettings(), expiringThresholdDays }),
      ).not.toThrow();
    },
  );

  test.each([-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'lanza DomainValidationError para el umbral %p',
    (expiringThresholdDays) => {
      expectDomainValidation('expiringThresholdDays', () =>
        createSettings({ ...validSettings(), expiringThresholdDays }),
      );
    },
  );

  test.each([1, 12, 240])(
    'acepta la garantía por defecto entera %p (1 y 240 inclusive)',
    (defaultWarrantyMonths) => {
      expect(() =>
        createSettings({ ...validSettings(), defaultWarrantyMonths }),
      ).not.toThrow();
    },
  );

  test.each([0, 241, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'lanza DomainValidationError para la garantía por defecto %p',
    (defaultWarrantyMonths) => {
      expectDomainValidation('defaultWarrantyMonths', () =>
        createSettings({ ...validSettings(), defaultWarrantyMonths }),
      );
    },
  );

  test('permite una lista vacía de offsets', () => {
    const settings = createSettings({
      ...validSettings(),
      reminderOffsetsDays: [],
    });

    expect(settings.reminderOffsetsDays).toEqual([]);
  });

  test('lanza DomainValidationError si algún offset no es entero positivo', () => {
    for (const reminderOffsetsDays of [
      [0],
      [-1],
      [1.5],
      [7, 0, 30],
    ] as const) {
      expectDomainValidation('reminderOffsetsDays', () =>
        createSettings({ ...validSettings(), reminderOffsetsDays }),
      );
    }
  });

  test('copia defensivamente reminderOffsetsDays', () => {
    const offsets = [7, 30, 90];
    const settings = createSettings({
      ...validSettings(),
      reminderOffsetsDays: offsets,
    });

    expect(settings.reminderOffsetsDays).not.toBe(offsets);

    offsets[0] = 999;
    expect(settings.reminderOffsetsDays).toEqual([7, 30, 90]);
  });
});

describe('updateSettings', () => {
  test('aplica cambios parciales conservando el resto', () => {
    const original = createSettings(validSettings());
    const updated = updateSettings(original, { currency: 'USD' });

    expect(updated.currency).toBe('USD');
    expect(updated.locale).toBe(original.locale);
    expect(updated.reminderOffsetsDays).toEqual([7, 30, 90]);
    expect(updated.notificationsEnabled).toBe(true);
    expect(updated.theme).toBe('system');
    expect(updated.expiringThresholdDays).toBe(30);
    expect(updated.defaultWarrantyMonths).toBe(12);
  });

  test('actualiza varios campos a la vez', () => {
    const updated = updateSettings(createSettings(validSettings()), {
      locale: '  en-US  ',
      notificationsEnabled: false,
      theme: 'dark',
      expiringThresholdDays: 60,
      defaultWarrantyMonths: 24,
    });

    expect(updated.locale).toBe('en-US');
    expect(updated.notificationsEnabled).toBe(false);
    expect(updated.theme).toBe('dark');
    expect(updated.expiringThresholdDays).toBe(60);
    expect(updated.defaultWarrantyMonths).toBe(24);
  });

  test('conserva los valores al omitir o pasar undefined', () => {
    const original = createSettings(validSettings());
    const updated = updateSettings(original, {
      currency: undefined,
      theme: undefined,
    });

    expect(updated).toEqual(original);
    expect(updated).not.toBe(original);
  });

  test('permite actualizar a una lista vacía de offsets', () => {
    const updated = updateSettings(createSettings(validSettings()), {
      reminderOffsetsDays: [],
    });

    expect(updated.reminderOffsetsDays).toEqual([]);
  });

  test('devuelve una nueva copia del array de offsets', () => {
    const original = createSettings(validSettings());
    const updated = updateSettings(original, { currency: 'EUR' });

    expect(updated.reminderOffsetsDays).toEqual(original.reminderOffsetsDays);
    expect(updated.reminderOffsetsDays).not.toBe(
      original.reminderOffsetsDays,
    );
  });

  test('delega la validación en createSettings y lanza para cada campo', () => {
    const cases = [
      [{ currency: 'GBP' as CurrencyCode }, 'currency'],
      [{ theme: 'blue' as Theme }, 'theme'],
      [{ reminderOffsetsDays: [0] }, 'reminderOffsetsDays'],
      [{ reminderOffsetsDays: [7, -1] }, 'reminderOffsetsDays'],
      [{ expiringThresholdDays: -1 }, 'expiringThresholdDays'],
      [{ expiringThresholdDays: 0.5 }, 'expiringThresholdDays'],
      [{ defaultWarrantyMonths: 0 }, 'defaultWarrantyMonths'],
      [{ defaultWarrantyMonths: 241 }, 'defaultWarrantyMonths'],
      [{ defaultWarrantyMonths: 1.5 }, 'defaultWarrantyMonths'],
    ] as const;

    for (const [changes, field] of cases) {
      expectDomainValidation(field, () =>
        updateSettings(createSettings(validSettings()), changes),
      );
    }
  });

  test('no muta la configuración original', () => {
    const original = createSettings(validSettings());
    const updated = updateSettings(original, {
      currency: 'USD',
      theme: 'dark',
      reminderOffsetsDays: [3],
    });

    expect(updated).not.toBe(original);
    expect(original.currency).toBe('MXN');
    expect(original.theme).toBe('system');
    expect(original.reminderOffsetsDays).toEqual([7, 30, 90]);
    expect(original.defaultWarrantyMonths).toBe(12);
  });
});
