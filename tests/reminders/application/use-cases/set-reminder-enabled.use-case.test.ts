import { DemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-database';
import { seedDemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-seed';
import { FixedClock, DEMO_TODAY } from '../../../../src/shared/infrastructure/demo/fixed-clock';
import { InMemoryReminderRepository } from '../../../../src/reminders/infrastructure/repositories/in-memory.reminder-repository';
import { InMemoryWarrantyRepository } from '../../../../src/warranties/infrastructure/repositories/in-memory.warranty-repository';
import { NotFoundError } from '../../../../src/shared/application/errors/application.errors';
import { ConflictError } from '../../../../src/shared/application/errors/application.errors';
import { CancelReminderUseCase } from '../../../../src/reminders/application/use-cases/cancel-reminder.use-case';
import {
  SetReminderEnabledUseCase,
  type SetReminderEnabledInput,
} from '../../../../src/reminders/application/use-cases/set-reminder-enabled.use-case';

async function createFixture() {
  const database = new DemoDatabase();
  seedDemoDatabase(database);

  const reminderRepository = new InMemoryReminderRepository(database);
  const realCancel = new CancelReminderUseCase({ reminderRepository });
  const cancelSpy = jest.fn(async (id: string) => realCancel.execute(id));

  const useCase = new SetReminderEnabledUseCase({
    reminderRepository,
    warrantyRepository: new InMemoryWarrantyRepository(database),
    cancelReminder: { execute: (id: string) => cancelSpy(id) },
    clock: new FixedClock(DEMO_TODAY),
  });

  return { database, reminderRepository, cancelSpy, useCase };
}

function toggle(reminderId: string, enabled: boolean): SetReminderEnabledInput {
  return { reminderId, enabled };
}

describe('SetReminderEnabledUseCase', () => {
  test('desactiva mediante CancelReminderUseCase y persiste la cancelación', async () => {
    const { reminderRepository, cancelSpy, useCase } = await createFixture();

    const result = await useCase.execute(toggle('reminder-demo-1-7', false));

    expect(cancelSpy).toHaveBeenCalledWith('reminder-demo-1-7');
    expect(result.status).toBe('cancelled');
    expect((await reminderRepository.findById('reminder-demo-1-7'))?.status).toBe('cancelled');
  });

  test('desactivar dos veces es idempotente (regla de CancelReminderUseCase)', async () => {
    const { useCase } = await createFixture();

    const first = await useCase.execute(toggle('reminder-demo-1-7', false));
    const second = await useCase.execute(toggle('reminder-demo-1-7', false));

    expect(first.status).toBe('cancelled');
    expect(second.status).toBe('cancelled');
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
    const reactivated = await useCase.execute(toggle('reminder-demo-1-7', true));

    // Ext del refri vence 2026-11-28: 7 días antes es 2026-11-21.
    expect(reactivated).toMatchObject({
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

  test('reactivar una fila ya programada es idempotente', async () => {
    const { useCase } = await createFixture();

    const result = await useCase.execute(toggle('reminder-demo-1-7', true));

    expect(result.status).toBe('scheduled');
    expect(result.fireAt).toBe('2026-11-21');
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
