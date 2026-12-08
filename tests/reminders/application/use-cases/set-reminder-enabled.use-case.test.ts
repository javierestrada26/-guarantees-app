import {
  FakeDatabase,
  FakeProductRepository,
  FakeReminderRepository,
  FakeStoreRepository,
  FakeWarrantyRepository,
  FakeNotificationScheduler,
  fixedClock,
} from '../../../helpers/fake-persistence';
import { DEMO_TODAY, seedDemoScenario } from '../../../helpers/demo-scenario';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import { ConflictError } from '../../../../src/shared/application/errors/application.errors';
import { CancelReminderUseCase } from '../../../../src/reminders/application/use-cases/cancel-reminder.use-case';
import {
  SetReminderEnabledUseCase,
  type SetReminderEnabledInput,
} from '../../../../src/reminders/application/use-cases/set-reminder-enabled.use-case';

async function createFixture() {
  const database = new FakeDatabase();
  seedDemoScenario(database);

  const reminderRepository = new FakeReminderRepository(database);
  const scheduler = new FakeNotificationScheduler();
  const realCancel = new CancelReminderUseCase({
    reminderRepository,
    notificationScheduler: scheduler,
  });
  const cancelSpy = jest.fn(async (id: string) => realCancel.execute(id));

  const useCase = new SetReminderEnabledUseCase({
    reminderRepository,
    warrantyRepository: new FakeWarrantyRepository(database),
    productRepository: new FakeProductRepository(database),
    storeRepository: new FakeStoreRepository(database),
    notificationScheduler: scheduler,
    cancelReminder: { execute: (id: string) => cancelSpy(id) },
    clock: fixedClock(DEMO_TODAY),
  });

  return { database, reminderRepository, scheduler, cancelSpy, useCase };
}

function toggle(reminderId: string, enabled: boolean): SetReminderEnabledInput {
  return { reminderId, enabled };
}

describe('SetReminderEnabledUseCase', () => {
  test('desactiva mediante CancelReminderUseCase y persiste la cancelación', async () => {
    const { reminderRepository, cancelSpy, useCase } = await createFixture();

    const result = await useCase.execute(toggle('reminder-demo-1-7', false));

    expect(cancelSpy).toHaveBeenCalledWith('reminder-demo-1-7');
    expect(result.reminder.status).toBe('cancelled');
    expect(result.notificationCancelFailed).toBe(false);
    expect((await reminderRepository.findById('reminder-demo-1-7'))?.status).toBe('cancelled');
  });

  test('una cancelación externa fallida se informa en el resultado (riesgo explícito)', async () => {
    const { reminderRepository, scheduler, useCase } = await createFixture();
    // El recordatorio demo se siembra scheduled sin notificationId: se le
    // asigna uno manualmente para forzar la cancelación externa.
    const reminder = await reminderRepository.findById('reminder-demo-1-7');
    await reminderRepository.save({ ...reminder!, notificationId: 'notification-demo' });
    scheduler.failCancelling = true;

    const result = await useCase.execute(toggle('reminder-demo-1-7', false));

    // El cambio de estado se aplica igualmente...
    expect(result.reminder.status).toBe('cancelled');
    expect((await reminderRepository.findById('reminder-demo-1-7'))?.status).toBe('cancelled');
    // ...y la UI puede avisar que la notificación podría seguir activa.
    expect(result.notificationCancelFailed).toBe(true);
  });

  test('desactivar dos veces es idempotente (regla de CancelReminderUseCase)', async () => {
    const { useCase } = await createFixture();

    const first = await useCase.execute(toggle('reminder-demo-1-7', false));
    const second = await useCase.execute(toggle('reminder-demo-1-7', false));

    expect(first.reminder.status).toBe('cancelled');
    expect(second.reminder.status).toBe('cancelled');
  });

  test('reactivar una fecha pasada lanza el error de aplicación', async () => {
    const { useCase } = await createFixture();

    let thrown: unknown;
    try {
      // Enviado el 2026-05-04 (audífonos, offset 30).
      await useCase.execute(toggle('reminder-demo-7-30', true));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ConflictError);
    expect((thrown as Error).message).toBe('Esa fecha ya pasó.');
  });

  test('reactiva recalculando fireAt desde la garantía y conserva el id de la fila', async () => {
    const { reminderRepository, useCase } = await createFixture();

    await useCase.execute(toggle('reminder-demo-1-7', false));
    const result = await useCase.execute(toggle('reminder-demo-1-7', true));

    // Ext del refri vence 2026-11-28: 7 días antes es 2026-11-21.
    expect(result.reminder).toMatchObject({
      id: 'reminder-demo-1-7',
      warrantyId: 'warranty-demo-1-ext',
      offsetDays: 7,
      status: 'scheduled',
      fireAt: '2026-11-21',
    });
    expect((await reminderRepository.findById('reminder-demo-1-7'))?.status).toBe('scheduled');
    // Sin duplicar filas: sigue habiendo 16 recordatorios.
    expect(await reminderRepository.findAll()).toHaveLength(16);
  });

  test('reactivar con permiso concedido programa la notificación y persiste su id', async () => {
    const { reminderRepository, scheduler, useCase } = await createFixture();
    scheduler.permissionGranted = true;

    await useCase.execute(toggle('reminder-demo-1-7', false));
    const result = await useCase.execute(toggle('reminder-demo-1-7', true));

    expect(result.notificationScheduled).toBe(true);
    expect(result.reminder.notificationId).toBe('notification-1');
    expect((await reminderRepository.findById('reminder-demo-1-7'))?.notificationId).toBe(
      'notification-1',
    );
    // El aviso lleva los datos del producto y su tienda (refri, Falabella).
    expect(scheduler.scheduledInputs).toEqual([
      {
        fireAt: '2026-11-21',
        productName: 'Refrigerador Samsung No Frost',
        storeName: 'Falabella',
        warrantyEndDate: '2026-11-28',
      },
    ]);
  });

  test('reactivar con permiso denegado guarda el recordatorio sin notificación', async () => {
    const { reminderRepository, scheduler, useCase } = await createFixture();
    scheduler.permissionGranted = false;

    await useCase.execute(toggle('reminder-demo-1-7', false));
    const result = await useCase.execute(toggle('reminder-demo-1-7', true));

    // El recordatorio queda guardado y programado en la app...
    expect(result.reminder.status).toBe('scheduled');
    expect((await reminderRepository.findById('reminder-demo-1-7'))?.status).toBe('scheduled');
    // ...pero sin notificación del sistema: nunca se simula un éxito.
    expect(result.notificationScheduled).toBe(false);
    expect(result.reminder.notificationId).toBeUndefined();
    expect(scheduler.scheduledInputs).toEqual([]);
  });

  test('una programación fallida al reactivar deja el recordatorio sin notificationId', async () => {
    const { scheduler, useCase } = await createFixture();
    scheduler.permissionGranted = true;
    scheduler.failScheduling = true;

    await useCase.execute(toggle('reminder-demo-1-7', false));
    const result = await useCase.execute(toggle('reminder-demo-1-7', true));

    expect(result.reminder.status).toBe('scheduled');
    expect(result.notificationScheduled).toBe(false);
    expect(result.reminder.notificationId).toBeUndefined();
  });

  test('reactivar una fila ya programada es idempotente', async () => {
    const { useCase } = await createFixture();

    const result = await useCase.execute(toggle('reminder-demo-1-7', true));

    expect(result.reminder.status).toBe('scheduled');
    expect(result.reminder.fireAt).toBe('2026-11-21');
    // Sin notificación previa en la siembra: el resultado no la inventa.
    expect(result.notificationScheduled).toBe(false);
  });

  test('lanza NotFoundError si el recordatorio no existe', async () => {
    const { useCase } = await createFixture();

    let thrown: unknown;
    try {
      await useCase.execute(toggle('reminder-inexistente', false));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Reminder');
  });

  test('lanza NotFoundError si la garantía desapareció al reactivar', async () => {
    const { database, useCase } = await createFixture();
    await useCase.execute(toggle('reminder-demo-1-7', false));
    database.collection('warranties').delete('warranty-demo-1-ext');

    let thrown: unknown;
    try {
      await useCase.execute(toggle('reminder-demo-1-7', true));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect((thrown as NotFoundError).entity).toBe('Warranty');
  });
});
