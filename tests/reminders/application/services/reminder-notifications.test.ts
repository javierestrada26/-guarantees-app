import type { Reminder } from '../../../../src/reminders/domain/entities/reminder.entity';
import type { ReminderRepository } from '../../../../src/reminders/domain/repositories/reminder.repository';
import type { Warranty } from '../../../../src/warranties/domain/entities/warranty.entity';
import type { Product } from '../../../../src/products/domain/entities/product.entity';
import type { ProductRepository } from '../../../../src/products/domain/repositories/product.repository';
import type { Store } from '../../../../src/stores/domain/entities/store.entity';
import type { StoreRepository } from '../../../../src/stores/domain/repositories/store.repository';
import {
  resolveReminderNotificationContext,
  scheduleReminderNotification,
} from '../../../../src/reminders/application/services/reminder-notifications';
import { FakeNotificationScheduler } from '../../../helpers/fake-persistence';

const TODAY = '2026-12-06';

/** Recordatorio ya persistido, como lo devuelve el repositorio. */
function persistedReminder(overrides: Partial<Reminder> = {}): Reminder {
  return {
    id: 'reminder-30d',
    warrantyId: 'warranty-demo',
    offsetDays: 30,
    fireAt: '2027-11-13',
    status: 'scheduled',
    createdAt: '2026-12-06',
    ...overrides,
  };
}

function demoWarranty(): Warranty {
  return {
    id: 'warranty-demo',
    productId: 'product-demo',
    type: 'manufacturer',
    provider: 'Fabricante',
    startDate: '2026-11-20',
    durationMonths: 12,
    endDate: '2027-11-20',
    isArchived: false,
    createdAt: '2026-11-20',
    updatedAt: '2026-11-20',
  };
}

function demoProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'product-demo',
    name: 'Taladro percutor',
    brand: 'Bosch',
    categoryId: 'category-demo',
    storeId: 'store-demo',
    purchaseDate: '2026-11-20',
    createdAt: '2026-11-20',
    updatedAt: '2026-11-20',
    ...overrides,
  };
}

/** Doble de `ReminderRepository`: registra los saves. */
function createReminderRepositoryDouble(): {
  repository: ReminderRepository;
  save: jest.Mock;
} {
  const save = jest.fn().mockResolvedValue(undefined);
  const repository: ReminderRepository = {
    findById: jest.fn(),
    findAll: jest.fn(),
    findByWarrantyId: jest.fn(),
    save,
    delete: jest.fn(),
  };
  return { repository, save };
}

function createProductRepositoryDouble(product: Product | null): ProductRepository {
  return {
    findById: jest.fn(async () => product),
    findAll: jest.fn(),
    findByCategoryId: jest.fn(),
    findByStoreId: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
}

function createStoreRepositoryDouble(store: Store | null): StoreRepository {
  return {
    findById: jest.fn(async () => store),
    findAll: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
  };
}

describe('scheduleReminderNotification (SPEC 13)', () => {
  test('un recordatorio futuro con permiso concedido recibe notificationId y se persiste', async () => {
    const scheduler = new FakeNotificationScheduler();
    scheduler.permissionGranted = true;
    const { repository, save } = createReminderRepositoryDouble();
    const reminder = persistedReminder();

    const result = await scheduleReminderNotification(
      { notificationScheduler: scheduler, reminderRepository: repository },
      reminder,
      {
        productName: 'Taladro percutor',
        storeName: 'Ferretería Central',
        warrantyEndDate: '2027-11-20',
      },
      TODAY,
    );

    expect(result.notificationScheduled).toBe(true);
    expect(result.reminder.notificationId).toBe('notification-1');
    // El id opaco se persiste después del commit de la creación.
    expect(save).toHaveBeenCalledWith({
      ...reminder,
      notificationId: 'notification-1',
    });
    expect(scheduler.scheduledInputs).toEqual([
      {
        fireAt: '2027-11-13',
        productName: 'Taladro percutor',
        storeName: 'Ferretería Central',
        warrantyEndDate: '2027-11-20',
      },
    ]);
  });

  test('una fecha pasada nunca se programa', async () => {
    const scheduler = new FakeNotificationScheduler();
    scheduler.permissionGranted = true;
    const { repository, save } = createReminderRepositoryDouble();

    const result = await scheduleReminderNotification(
      { notificationScheduler: scheduler, reminderRepository: repository },
      persistedReminder({ fireAt: '2026-12-05' }),
      {
        productName: 'Taladro percutor',
        storeName: null,
        warrantyEndDate: '2027-11-20',
      },
      TODAY,
    );

    expect(result.notificationScheduled).toBe(false);
    expect(scheduler.scheduledInputs).toEqual([]);
    expect(save).not.toHaveBeenCalled();
  });

  test('un fallo del scheduler deja el recordatorio sin notificationId y no lanza', async () => {
    const scheduler = new FakeNotificationScheduler();
    scheduler.failScheduling = true;
    const { repository, save } = createReminderRepositoryDouble();
    const reminder = persistedReminder();

    const result = await scheduleReminderNotification(
      { notificationScheduler: scheduler, reminderRepository: repository },
      reminder,
      {
        productName: 'Taladro percutor',
        storeName: null,
        warrantyEndDate: '2027-11-20',
      },
      TODAY,
    );

    // El error técnico no cruza a la UI: el resultado lo traduce.
    expect(result.notificationScheduled).toBe(false);
    expect(result.reminder).toEqual(reminder);
    expect(save).not.toHaveBeenCalled();
  });
});

describe('resolveReminderNotificationContext (SPEC 13)', () => {
  test('resuelve producto y tienda de la garantía', async () => {
    const context = await resolveReminderNotificationContext(
      {
        productRepository: createProductRepositoryDouble(demoProduct()),
        storeRepository: createStoreRepositoryDouble({
          id: 'store-demo',
          name: 'Ferretería Central',
          createdAt: '2026-11-01',
        }),
      },
      demoWarranty(),
    );

    expect(context).toEqual({
      productName: 'Taladro percutor',
      storeName: 'Ferretería Central',
      warrantyEndDate: '2027-11-20',
    });
  });

  test('sin storeId el aviso se compone sin tienda', async () => {
    const context = await resolveReminderNotificationContext(
      {
        productRepository: createProductRepositoryDouble(demoProduct({ storeId: undefined })),
        storeRepository: createStoreRepositoryDouble(null),
      },
      demoWarranty(),
    );

    expect(context).toEqual({
      productName: 'Taladro percutor',
      storeName: null,
      warrantyEndDate: '2027-11-20',
    });
  });

  test('un producto desaparecido degrada a null (sin notificación)', async () => {
    const context = await resolveReminderNotificationContext(
      {
        productRepository: createProductRepositoryDouble(null),
        storeRepository: createStoreRepositoryDouble(null),
      },
      demoWarranty(),
    );

    expect(context).toBeNull();
  });
});
