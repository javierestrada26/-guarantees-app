import {
  type Settings,
  type Theme,
} from '../../../../src/settings/domain/entities/settings.entity';
import {
  toSettings,
  toSettingsRow,
  type SettingsRow,
} from '../../../../src/settings/infrastructure/mappers/settings.mapper';
import { DomainValidationError } from '../../../../src/shared/domain/errors/domain.errors';
import type { CurrencyCode } from '../../../../src/shared/domain/value-objects/money.vo';

function fullRow(): SettingsRow {
  return {
    id: 1,
    currency: 'MXN',
    locale: 'es-MX',
    reminder_offsets_days: '[7,30,90]',
    notifications_enabled: 1,
    theme: 'system',
    expiring_threshold_days: 30,
    default_warranty_months: 12,
  };
}

function rowWithOffsets(reminderOffsetsDays: readonly number[]): SettingsRow {
  return {
    ...fullRow(),
    reminder_offsets_days: JSON.stringify(reminderOffsetsDays),
  };
}

const fullSettings: Settings = {
  currency: 'MXN',
  locale: 'es-MX',
  reminderOffsetsDays: [7, 30, 90],
  notificationsEnabled: true,
  theme: 'system',
  expiringThresholdDays: 30,
  defaultWarrantyMonths: 12,
};

function settingsWithOffsets(
  reminderOffsetsDays: readonly number[],
): Settings {
  return { ...fullSettings, reminderOffsetsDays };
}

function catchMapperError(row: SettingsRow): unknown {
  try {
    toSettings(row);
  } catch (error) {
    return error;
  }
  throw new Error('Se esperaba que la rehidratación rechazara la fila.');
}

function expectDomainField(error: unknown, field: string): void {
  expect(error).toBeInstanceOf(DomainValidationError);
  expect((error as DomainValidationError).field).toBe(field);
}

describe('toSettings', () => {
  test('convierte la fila completa y notifications_enabled = 1 en true', () => {
    expect(toSettings(fullRow())).toEqual(fullSettings);
  });

  test('convierte notifications_enabled = 0 en false', () => {
    const settings = toSettings({ ...fullRow(), notifications_enabled: 0 });

    expect(settings.notificationsEnabled).toBe(false);
  });

  test('rehidrata mediante la factoría y recorta locale', () => {
    const settings = toSettings({ ...fullRow(), locale: '  es-MX  ' });

    expect(settings.locale).toBe('es-MX');
  });

  test.each(['[7,30,', 'no-es-json'])(
    'normaliza JSON mal formado como DomainValidationError (%s)',
    (serialized) => {
      const error = catchMapperError({
        ...fullRow(),
        reminder_offsets_days: serialized,
      });

      expectDomainField(error, 'reminderOffsetsDays');
      expect(error).not.toBeInstanceOf(SyntaxError);
    },
  );

  test.each(['{"days":[7]}', '7', '"7,30"', 'null', 'true'])(
    'normaliza la raíz JSON no array como DomainValidationError (%s)',
    (serialized) => {
      const error = catchMapperError({
        ...fullRow(),
        reminder_offsets_days: serialized,
      });

      expectDomainField(error, 'reminderOffsetsDays');
      expect(error).not.toBeInstanceOf(TypeError);
    },
  );

  test.each(['[0]', '[-1,7]', '[1.5]', '["7"]', '[null]'])(
    'delega los elementos inválidos a createSettings sin envolver su error (%s)',
    (serialized) => {
      const error = catchMapperError({
        ...fullRow(),
        reminder_offsets_days: serialized,
      });

      expectDomainField(error, 'reminderOffsetsDays');
      expect((error as DomainValidationError).message).toContain(
        'debe contener solo enteros positivos',
      );
    },
  );

  test.each([
    ['moneda', { ...fullRow(), currency: 'GBP' as CurrencyCode }, 'currency'],
    ['tema', { ...fullRow(), theme: 'blue' as Theme }, 'theme'],
    [
      'umbral',
      { ...fullRow(), expiring_threshold_days: -1 },
      'expiringThresholdDays',
    ],
    [
      'garantía por defecto',
      { ...fullRow(), default_warranty_months: 0 },
      'defaultWarrantyMonths',
    ],
  ] as Array<[string, SettingsRow, string]>)(
    'propaga el error de factoría de %s sin normalizarlo como JSON',
    (_kind, row, field) => {
      expectDomainField(catchMapperError(row), field);
    },
  );
});

describe('toSettingsRow', () => {
  test('serializa la entidad, fija id = 1 y convierte true en 1', () => {
    const row = toSettingsRow(fullSettings);

    expect(row).toEqual(fullRow());
    expect(row.id).toBe(1);
    expect(Object.keys(row)).toHaveLength(8);
  });

  test('convierte false en 0 y conserva orden y duplicados en el JSON', () => {
    const row = toSettingsRow({
      ...fullSettings,
      reminderOffsetsDays: [90, 7, 90, 30],
      notificationsEnabled: false,
    });

    expect(row.reminder_offsets_days).toBe('[90,7,90,30]');
    expect(row.notifications_enabled).toBe(0);
  });

  test('serializa un array vacío sin sustituirlo por valores por defecto', () => {
    expect(toSettingsRow(settingsWithOffsets([])).reminder_offsets_days).toBe(
      '[]',
    );
  });
});

describe('recorrido bidireccional', () => {
  test.each([
    ['ordenado', fullRow()],
    ['con duplicados', rowWithOffsets([90, 7, 90, 30])],
    ['vacío', rowWithOffsets([])],
  ] as Array<[string, SettingsRow]>)(
    'conserva los offsets en fila → configuración → fila (%s)',
    (_kind, row) => {
      expect(toSettingsRow(toSettings(row))).toEqual(row);
    },
  );

  test.each([
    ['ordenado', fullSettings],
    ['con duplicados', settingsWithOffsets([90, 7, 90, 30])],
    ['vacío', settingsWithOffsets([])],
  ] as Array<[string, Settings]>)(
    'conserva los offsets en configuración → fila → configuración (%s)',
    (_kind, settings) => {
      expect(toSettings(toSettingsRow(settings))).toEqual(settings);
    },
  );
});
