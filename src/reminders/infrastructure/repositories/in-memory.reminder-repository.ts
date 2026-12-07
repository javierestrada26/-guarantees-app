import type { Reminder } from '../../domain/entities/reminder.entity';
import type { ReminderRepository } from '../../domain/repositories/reminder.repository';
import type { DemoDatabase } from '../../../shared/infrastructure/demo/demo-database';

/**
 * Implementación en memoria de `ReminderRepository` (SPEC 11).
 *
 * Respaldada por la colección `'reminders'` de `DemoDatabase`.
 */
export class InMemoryReminderRepository implements ReminderRepository {
  private readonly database: DemoDatabase;

  constructor(database: DemoDatabase) {
    this.database = database;
  }

  async findById(id: string): Promise<Reminder | null> {
    return this.database.collection<Reminder>('reminders').get(id) ?? null;
  }

  async findAll(): Promise<readonly Reminder[]> {
    return Array.from(this.database.collection<Reminder>('reminders').values());
  }

  async findByWarrantyId(warrantyId: string): Promise<readonly Reminder[]> {
    return (await this.findAll()).filter((reminder) => reminder.warrantyId === warrantyId);
  }

  async save(reminder: Reminder): Promise<void> {
    this.database.collection<Reminder>('reminders').set(reminder.id, reminder);
  }

  async delete(id: string): Promise<void> {
    this.database.collection<Reminder>('reminders').delete(id);
  }
}
