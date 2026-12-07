import {
  createReminder,
  type Reminder,
} from '../../../../src/reminders/domain/entities/reminder.entity';
import type { ReminderRepository } from '../../../../src/reminders/domain/repositories/reminder.repository';
import { InMemoryReminderRepository } from '../../../../src/reminders/infrastructure/repositories/in-memory.reminder-repository';
import { DemoDatabase } from '../../../../src/shared/infrastructure/demo/demo-database';

const WARRANTY_END = '2027-11-15';

function reminder(id: string, warrantyId: string, offsetDays = 30): Reminder {
  return createReminder(
    {
      id,
      warrantyId,
      offsetDays,
      status: 'scheduled',
      createdAt: '2026-11-15',
    },
    WARRANTY_END,
  );
}

function createRepository(): { database: DemoDatabase; repository: ReminderRepository } {
  const database = new DemoDatabase();
  const repository: ReminderRepository = new InMemoryReminderRepository(database);
  return { database, repository };
}

describe('InMemoryReminderRepository', () => {
  test('findById devuelve el recordatorio guardado y null si no existe', async () => {
    const { repository } = createRepository();
    const first = reminder('reminder-1', 'warranty-1');
    await repository.save(first);

    expect(await repository.findById('reminder-1')).toEqual(first);
    expect(await repository.findById('reminder-x')).toBeNull();
  });

  test('findAll conserva el orden de inserción', async () => {
    const { repository } = createRepository();
    const first = reminder('reminder-1', 'warranty-1', 30);
    const second = reminder('reminder-2', 'warranty-1', 7);
    await repository.save(first);
    await repository.save(second);

    expect(await repository.findAll()).toEqual([first, second]);
  });

  test('findByWarrantyId filtra por garantía exacta', async () => {
    const { repository } = createRepository();
    await repository.save(reminder('reminder-1', 'warranty-1', 30));
    await repository.save(reminder('reminder-2', 'warranty-1', 7));
    await repository.save(reminder('reminder-3', 'warranty-2', 30));

    const found = await repository.findByWarrantyId('warranty-1');

    expect(found.map((r) => r.id)).toEqual(['reminder-1', 'reminder-2']);
  });

  test('save inserta y actualiza por id (upsert)', async () => {
    const { repository } = createRepository();
    await repository.save(reminder('reminder-1', 'warranty-1', 30));
    const cancelled = { ...reminder('reminder-1', 'warranty-1', 30), status: 'cancelled' as const };
    await repository.save(cancelled);

    expect(await repository.findAll()).toEqual([cancelled]);
  });

  test('delete borra por id y no falla si no existe', async () => {
    const { repository } = createRepository();
    await repository.save(reminder('reminder-1', 'warranty-1'));

    await expect(repository.delete('reminder-x')).resolves.toBeUndefined();
    await repository.delete('reminder-1');

    expect(await repository.findAll()).toEqual([]);
  });
});
