import {
  createReminder,
  type Reminder,
} from '../../../../src/reminders/domain/entities/reminder.entity';
import type { ReminderRepository } from '../../../../src/reminders/domain/repositories/reminder.repository';
import type { Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../../../src/warranties/domain/repositories/warranty.repository';
import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import type { Store } from '../../../../src/stores/domain/entities/store.entity';
import type { StoreRepository } from '../../../../src/stores/domain/repositories/store.repository';
import type { Settings } from '../../../../src/settings/domain/entities/settings.entity';
import type { SettingsRepository } from '../../../../src/settings/domain/repositories/settings.repository';
import type { Clock } from '../../../../src/shared/domain/services/clock';
import type { IdGenerator } from '../../../../src/shared/domain/services/id-generator';
import type { TransactionManager } from '../../../../src/shared/application/ports/transaction-manager';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import { ScheduleWarrantyRemindersUseCase } from '../../../../src/reminders/application/use-cases/schedule-warranty-reminders.use-case';
import { FakeNotificationScheduler } from '../../../helpers/fake-persistence';

/** Fecha que devuelve el doble de `Clock`. */
const TODAY = '2026-12-06';

const WARRANTY_ID = 'warranty-fabricante-taladro';

/** `addMonths('2026-11-20', 12)`: fin de la garantía de ejemplo. */
const WARRANTY_END_DATE = '2027-11-20';

/** Garantía existente, como la rehidrataría el repositorio. */
function existingWarranty(): Warranty {
  return {
    id: WARRANTY_ID,
    productId: 'product-taladro',
    type: 'manufacturer',
    provider: 'Bosch',
    startDate: '2026-11-20',
    durationMonths: 12,
    endDate: WARRANTY_END_DATE,
    isArchived: false,
    createdAt: '2026-11-20',
    updatedAt: '2026-11-20',
  };
}

/** Producto de la garantía, para el contexto de la notificación. */
function existingProduct(): Product {
  return {
    id: 'product-taladro',
    name: 'Taladro percutor',
    brand: 'Bosch',
    categoryId: 'category-demo-herramientas',
    storeId: 'store-ferreteria-central',
    purchaseDate: '2026-11-20',
    createdAt: '2026-11-20',
    updatedAt: '2026-11-20',
  };
}

/** Tienda del producto, para el contexto de la notificación. */
function existingStore(): Store {
  return { id: 'store-ferreteria-central', name: 'Ferretería Central', createdAt: '2026-11-01' };
}

/** Configuración con los offsets indicados. */
function settings(
  reminderOffsetsDays: readonly number[],
  notificationsEnabled = true,
): Settings {
  return {
    currency: 'MXN',
    locale: 'es-MX',
    reminderOffsetsDays,
    notificationsEnabled,
    theme: 'system',
    expiringThresholdDays: 30,
    defaultWarrantyMonths: 12,
  };
}

/** Recordatorio ya persistido para la garantía. */
function existingReminderWith(
  offsetDays: number,
  status: Reminder['status'],
): Reminder {
  return {
    id: `reminder-previo-${offsetDays}-${status}`,
    warrantyId: WARRANTY_ID,
    offsetDays,
    fireAt: '2027-10-21',
    status,
    createdAt: '2026-11-20',
  };
}

/** Recordatorio nuevo esperado, construido con la misma factoría. */
function expectedReminder(id: string, offsetDays: number): Reminder {
  return createReminder(
    {
      id,
      warrantyId: WARRANTY_ID,
      offsetDays,
      status: 'scheduled',
      createdAt: TODAY,
    },
    WARRANTY_END_DATE,
  );
}

/** Datos que sirven los dobles de los puertos. */
interface ScenarioData {
  readonly warranty: Warranty | null;
  readonly settings: Settings;
  readonly existingReminders: readonly Reminder[];
  /** Producto y tienda que responden los repositorios (fase de aviso). */
  readonly product?: Product | null;
  readonly store?: Store | null;
  /** Etiqueta de la operación que debe fallar (propaga el error). */
  readonly failAt?: string;
  /** `false`: el doble de `TransactionManager` no ejecuta el callback. */
  readonly invokeOperation?: boolean;
}

/**
 * Dobles de los puertos del caso de uso. Las operaciones de repositorio
 * registran su etiqueta en `order` para verificar que la base ocurre
 * dentro de la transacción y en la secuencia correcta; `failAt` hace
 * fallar una operación concreta para probar la propagación. El doble de
 * `NotificationScheduler` (`scheduler`) controla permisos y fallos.
 */
function createScenario(data: ScenarioData): {
  order: string[];
  runInTransaction: jest.Mock;
  today: jest.Mock;
  generate: jest.Mock;
  save: jest.Mock;
  scheduler: FakeNotificationScheduler;
  useCase: ScheduleWarrantyRemindersUseCase;
} {
  const order: string[] = [];

  const maybeFail = (entry: string): void => {
    if (data.failAt !== undefined && data.failAt === entry) {
      throw new Error(`fallo simulado en ${entry}`);
    }
  };

  const runInTransaction = jest.fn(
    async (
      operation: () => Promise<{
        readonly created: readonly Reminder[];
        readonly warranty: Warranty | null;
        readonly today: string;
      }>,
    ): Promise<{
      readonly created: readonly Reminder[];
      readonly warranty: Warranty | null;
      readonly today: string;
    }> => {
      order.push('transaction.runInTransaction');
      if (data.invokeOperation === false) {
        return { created: [], warranty: null, today: '' };
      }
      return operation();
    },
  );
  // `jest.fn` infiere una firma concreta (no genérica); el puerto exige
  // la firma genérica `runInTransaction<T>`, de ahí la conversión de doble.
  const transactionManager: TransactionManager = {
    runInTransaction:
      runInTransaction as unknown as TransactionManager['runInTransaction'],
  };

  const warrantyRepository: WarrantyRepository = {
    findById: jest.fn(async (id: string): Promise<Warranty | null> => {
      const entry = `warranty.findById:${id}`;
      order.push(entry);
      maybeFail(entry);
      return data.warranty;
    }),
    findAll: jest.fn(),
    findByProductId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };

  const settingsRepository: SettingsRepository = {
    get: jest.fn(async (): Promise<Settings> => {
      order.push('settings.get');
      maybeFail('settings.get');
      return data.settings;
    }),
    save: jest.fn(),
  };

  const save = jest.fn(async (reminder: Reminder): Promise<void> => {
    const entry = `reminder.save:${reminder.id}`;
    order.push(entry);
    maybeFail(entry);
  });
  const reminderRepository: ReminderRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByWarrantyId: jest.fn(
      async (warrantyId: string): Promise<readonly Reminder[]> => {
        const entry = `reminder.findByWarrantyId:${warrantyId}`;
        order.push(entry);
        maybeFail(entry);
        return data.existingReminders;
      },
    ),
    save,
    delete: jest.fn(),
  };

  const productRepository: ProductRepository = {
    findById: jest.fn(async (): Promise<Product | null> => data.product ?? null),
    findAll: jest.fn(),
    findByCategoryId: jest.fn(),
    findByStoreId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };

  const storeRepository: StoreRepository = {
    findById: jest.fn(async (): Promise<Store | null> => data.store ?? null),
    findAll: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };

  const today = jest.fn().mockReturnValue(TODAY);
  const clock: Clock = { today };

  let generatedCount = 0;
  const generate = jest.fn((): string => `reminder-nuevo-${++generatedCount}`);
  const idGenerator: IdGenerator = { generate };

  const scheduler = new FakeNotificationScheduler();

  const useCase = new ScheduleWarrantyRemindersUseCase({
    warrantyRepository,
    reminderRepository,
    productRepository,
    storeRepository,
    settingsRepository,
    notificationScheduler: scheduler,
    clock,
    idGenerator,
    transactionManager,
  });

  return { order, runInTransaction, today, generate, save, scheduler, useCase };
}

describe('ScheduleWarrantyRemindersUseCase', () => {
  test('planifica con una única fecha y un id por recordatorio, guarda secuencialmente y devuelve solo los nuevos', async () => {
    const scenario = createScenario({
      warranty: existingWarranty(),
      settings: settings([7, 30]),
      existingReminders: [],
    });

    const created = await scenario.useCase.execute(WARRANTY_ID);

    expect(scenario.runInTransaction).toHaveBeenCalledTimes(1);
    expect(scenario.today).toHaveBeenCalledTimes(1);
    expect(scenario.generate).toHaveBeenCalledTimes(2);

    const first = expectedReminder('reminder-nuevo-1', 7);
    const second = expectedReminder('reminder-nuevo-2', 30);
    expect(first.fireAt).toBe('2027-11-13');
    expect(second.fireAt).toBe('2027-10-21');
    expect(scenario.save).toHaveBeenCalledTimes(2);
    expect(scenario.save).toHaveBeenNthCalledWith(1, first);
    expect(scenario.save).toHaveBeenNthCalledWith(2, second);

    expect(created.map((result) => result.reminder)).toEqual([first, second]);
    // Sin permiso (doble por defecto): sin notificationId y el
    // resultado lo dice explícitamente.
    expect(created.map((result) => result.notificationScheduled)).toEqual([
      false,
      false,
    ]);
    expect(created[0]!.reminder.notificationId).toBeUndefined();
    expect(created[1]!.reminder.notificationId).toBeUndefined();
    expect(scenario.scheduler.scheduledInputs).toEqual([]);

    expect(scenario.order).toEqual([
      'transaction.runInTransaction',
      `warranty.findById:${WARRANTY_ID}`,
      'settings.get',
      `reminder.findByWarrantyId:${WARRANTY_ID}`,
      'reminder.save:reminder-nuevo-1',
      'reminder.save:reminder-nuevo-2',
    ]);
  });

  test('un recordatorio futuro con permiso concedido recibe notificationId y se persiste', async () => {
    const scenario = createScenario({
      warranty: existingWarranty(),
      settings: settings([7, 30]),
      existingReminders: [],
      product: existingProduct(),
      store: existingStore(),
    });
    scenario.scheduler.permissionGranted = true;

    const created = await scenario.useCase.execute(WARRANTY_ID);

    expect(created.map((result) => result.notificationScheduled)).toEqual([
      true,
      true,
    ]);
    // El id opaco del sistema queda persistido en cada recordatorio.
    expect(created[0]!.reminder.notificationId).toBe('notification-1');
    expect(created[1]!.reminder.notificationId).toBe('notification-2');
    // El save de la base ocurre dos veces por recordatorio: creación
    // (transaccional) y persistencia del notificationId (después).
    expect(scenario.save).toHaveBeenCalledTimes(4);
    expect(scenario.save).toHaveBeenNthCalledWith(
      3,
      { ...expectedReminder('reminder-nuevo-1', 7), notificationId: 'notification-1' },
    );
    expect(scenario.save).toHaveBeenNthCalledWith(
      4,
      { ...expectedReminder('reminder-nuevo-2', 30), notificationId: 'notification-2' },
    );
    // La entrada del aviso lleva producto, tienda y fin de garantía.
    expect(scenario.scheduler.scheduledInputs).toEqual([
      {
        fireAt: '2027-11-13',
        productName: 'Taladro percutor',
        storeName: 'Ferretería Central',
        warrantyEndDate: WARRANTY_END_DATE,
      },
      {
        fireAt: '2027-10-21',
        productName: 'Taladro percutor',
        storeName: 'Ferretería Central',
        warrantyEndDate: WARRANTY_END_DATE,
      },
    ]);
  });

  test('un permiso denegado guarda el recordatorio y nunca llama a schedule', async () => {
    const scenario = createScenario({
      warranty: existingWarranty(),
      settings: settings([7, 30]),
      existingReminders: [],
      product: existingProduct(),
      store: existingStore(),
    });
    scenario.scheduler.permissionGranted = false;

    const created = await scenario.useCase.execute(WARRANTY_ID);

    expect(created.map((result) => result.notificationScheduled)).toEqual([
      false,
      false,
    ]);
    expect(created[0]!.reminder.notificationId).toBeUndefined();
    expect(scenario.scheduler.scheduledInputs).toEqual([]);
    // Solo los saves transaccionales: nada se reescribe tras el commit.
    expect(scenario.save).toHaveBeenCalledTimes(2);
  });

  test('una programación fallida guarda el recordatorio sin notificationId y no lanza', async () => {
    const scenario = createScenario({
      warranty: existingWarranty(),
      settings: settings([7, 30]),
      existingReminders: [],
      product: existingProduct(),
      store: existingStore(),
    });
    scenario.scheduler.permissionGranted = true;
    scenario.scheduler.failScheduling = true;

    const created = await scenario.useCase.execute(WARRANTY_ID);

    // El error técnico no cruza a la UI: resultado explícito.
    expect(created.map((result) => result.notificationScheduled)).toEqual([
      false,
      false,
    ]);
    expect(created[0]!.reminder.notificationId).toBeUndefined();
    expect(scenario.save).toHaveBeenCalledTimes(2);
  });

  test('una fecha pasada nunca se programa aunque el permiso esté concedido', async () => {
    const scenario = createScenario({
      warranty: existingWarranty(),
      settings: settings([7, 349, 30]),
      existingReminders: [],
      product: existingProduct(),
      store: existingStore(),
    });
    scenario.scheduler.permissionGranted = true;

    const created = await scenario.useCase.execute(WARRANTY_ID);

    // El plan excluye los offsets con fireAt <= hoy (349 y 350 no
    // generan recordatorio); los futuros sí se programan.
    expect(created.map((result) => result.reminder.offsetDays)).toEqual([7, 30]);
    expect(scenario.scheduler.scheduledInputs).toHaveLength(2);
  });

  test('no ejecuta ninguna lectura ni escritura fuera del callback transaccional', async () => {
    const scenario = createScenario({
      warranty: existingWarranty(),
      settings: settings([7, 30]),
      existingReminders: [],
      invokeOperation: false,
    });

    const created = await scenario.useCase.execute(WARRANTY_ID);

    expect(created).toEqual([]);
    expect(scenario.runInTransaction).toHaveBeenCalledTimes(1);
    expect(scenario.order).toEqual(['transaction.runInTransaction']);
    expect(scenario.today).not.toHaveBeenCalled();
    expect(scenario.generate).not.toHaveBeenCalled();
    expect(scenario.save).not.toHaveBeenCalled();
    // Sin plan no hay fase de notificaciones: ni permiso se consulta.
    expect(scenario.scheduler.scheduledInputs).toEqual([]);
  });

  test('lanza NotFoundError y no consulta configuración ni recordatorios cuando la garantía no existe', async () => {
    const scenario = createScenario({
      warranty: null,
      settings: settings([7, 30]),
      existingReminders: [],
    });

    let thrown: unknown;
    try {
      await scenario.useCase.execute(WARRANTY_ID);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Warranty');
    expect((thrown as NotFoundError).id).toBe(WARRANTY_ID);
    expect(scenario.order).toEqual([
      'transaction.runInTransaction',
      `warranty.findById:${WARRANTY_ID}`,
    ]);
    expect(scenario.today).not.toHaveBeenCalled();
    expect(scenario.generate).not.toHaveBeenCalled();
    expect(scenario.save).not.toHaveBeenCalled();
  });

  test('devuelve [] sin consultar recordatorios cuando las notificaciones están desactivadas', async () => {
    const scenario = createScenario({
      warranty: existingWarranty(),
      settings: settings([7, 30], false),
      existingReminders: [],
    });

    const created = await scenario.useCase.execute(WARRANTY_ID);

    expect(created).toEqual([]);
    expect(scenario.order).toEqual([
      'transaction.runInTransaction',
      `warranty.findById:${WARRANTY_ID}`,
      'settings.get',
    ]);
    expect(scenario.today).not.toHaveBeenCalled();
    expect(scenario.generate).not.toHaveBeenCalled();
    expect(scenario.save).not.toHaveBeenCalled();
  });

  test('omite los offsets ya existentes en los tres estados y devuelve exclusivamente los nuevos', async () => {
    const scenario = createScenario({
      warranty: existingWarranty(),
      settings: settings([7, 30, 90, 120]),
      existingReminders: [
        existingReminderWith(7, 'scheduled'),
        existingReminderWith(30, 'sent'),
        existingReminderWith(90, 'cancelled'),
      ],
    });

    const created = await scenario.useCase.execute(WARRANTY_ID);

    expect(scenario.generate).toHaveBeenCalledTimes(1);
    expect(scenario.save).toHaveBeenCalledTimes(1);
    expect(scenario.save).toHaveBeenCalledWith(
      expectedReminder('reminder-nuevo-1', 120),
    );
    expect(created.map((result) => result.reminder)).toEqual([
      expectedReminder('reminder-nuevo-1', 120),
    ]);
    expect(scenario.order).toEqual([
      'transaction.runInTransaction',
      `warranty.findById:${WARRANTY_ID}`,
      'settings.get',
      `reminder.findByWarrantyId:${WARRANTY_ID}`,
      'reminder.save:reminder-nuevo-1',
    ]);
  });

  test('conserva el orden y los duplicados de reminderOffsetsDays dentro de la misma ejecución', async () => {
    const scenario = createScenario({
      warranty: existingWarranty(),
      settings: settings([30, 7, 30]),
      existingReminders: [],
    });

    const created = await scenario.useCase.execute(WARRANTY_ID);

    expect(created.map((result) => result.reminder.offsetDays)).toEqual([
      30, 7, 30,
    ]);
    expect(scenario.generate).toHaveBeenCalledTimes(3);
    expect(scenario.save).toHaveBeenNthCalledWith(
      1,
      expectedReminder('reminder-nuevo-1', 30),
    );
    expect(scenario.save).toHaveBeenNthCalledWith(
      2,
      expectedReminder('reminder-nuevo-2', 7),
    );
    expect(scenario.save).toHaveBeenNthCalledWith(
      3,
      expectedReminder('reminder-nuevo-3', 30),
    );
  });

  test('omite los offsets cuyo fireAt es anterior o igual a hoy', async () => {
    const scenario = createScenario({
      warranty: existingWarranty(),
      // 349 -> fireAt 2026-12-06 (hoy), 350 -> 2026-12-05 (pasado).
      settings: settings([7, 349, 350, 30]),
      existingReminders: [],
    });

    const created = await scenario.useCase.execute(WARRANTY_ID);

    expect(created.map((result) => result.reminder.offsetDays)).toEqual([7, 30]);
    expect(scenario.generate).toHaveBeenCalledTimes(2);
    expect(scenario.save).toHaveBeenCalledTimes(2);
  });

  test('un plan vacío no genera identificadores ni ejecuta save', async () => {
    const scenario = createScenario({
      warranty: existingWarranty(),
      settings: settings([30, 7]),
      existingReminders: [
        existingReminderWith(30, 'scheduled'),
        existingReminderWith(7, 'sent'),
      ],
    });

    const created = await scenario.useCase.execute(WARRANTY_ID);

    expect(created).toEqual([]);
    // La fecha se solicita para calcular el plan, aunque quede vacío.
    expect(scenario.today).toHaveBeenCalledTimes(1);
    expect(scenario.generate).not.toHaveBeenCalled();
    expect(scenario.save).not.toHaveBeenCalled();
    expect(scenario.order).toEqual([
      'transaction.runInTransaction',
      `warranty.findById:${WARRANTY_ID}`,
      'settings.get',
      `reminder.findByWarrantyId:${WARRANTY_ID}`,
    ]);
  });

  test('propaga el error de un save intermedio sin fallback ni saves posteriores', async () => {
    const failEntry = 'reminder.save:reminder-nuevo-2';
    const scenario = createScenario({
      warranty: existingWarranty(),
      settings: settings([7, 30]),
      existingReminders: [],
      failAt: failEntry,
    });

    await expect(scenario.useCase.execute(WARRANTY_ID)).rejects.toThrow(
      `fallo simulado en ${failEntry}`,
    );

    // El primer recordatorio se guardó antes del fallo; el rollback real
    // es responsabilidad del adaptador de `TransactionManager`.
    expect(scenario.order).toEqual([
      'transaction.runInTransaction',
      `warranty.findById:${WARRANTY_ID}`,
      'settings.get',
      `reminder.findByWarrantyId:${WARRANTY_ID}`,
      'reminder.save:reminder-nuevo-1',
      failEntry,
    ]);
  });

  test('propaga sin envolver el error del repositorio de recordatorios al consultar', async () => {
    const scenario = createScenario({
      warranty: existingWarranty(),
      settings: settings([7, 30]),
      existingReminders: [],
      failAt: `reminder.findByWarrantyId:${WARRANTY_ID}`,
    });

    await expect(
      scenario.useCase.execute(WARRANTY_ID),
    ).rejects.toThrow(
      `fallo simulado en reminder.findByWarrantyId:${WARRANTY_ID}`,
    );
    expect(scenario.today).not.toHaveBeenCalled();
    expect(scenario.generate).not.toHaveBeenCalled();
    expect(scenario.save).not.toHaveBeenCalled();
  });

  test('propaga sin envolver el error del TransactionManager sin ejecutar nada', async () => {
    const scenario = createScenario({
      warranty: existingWarranty(),
      settings: settings([7, 30]),
      existingReminders: [],
    });
    const failure = new Error('fallo al abrir la transacción');
    scenario.runInTransaction.mockRejectedValueOnce(failure);

    await expect(scenario.useCase.execute(WARRANTY_ID)).rejects.toBe(failure);
    expect(scenario.order).toEqual([]);
    expect(scenario.today).not.toHaveBeenCalled();
    expect(scenario.generate).not.toHaveBeenCalled();
    expect(scenario.save).not.toHaveBeenCalled();
  });
});
