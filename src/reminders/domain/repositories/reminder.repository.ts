import type { Reminder } from "../entities/reminder.entity";

export interface ReminderRepository {
  findById(id: string): Promise<Reminder | null>;
  findAll(): Promise<readonly Reminder[]>;
  findByWarrantyId(warrantyId: string): Promise<readonly Reminder[]>;
  save(reminder: Reminder): Promise<void>;
  delete(id: string): Promise<void>;
}
