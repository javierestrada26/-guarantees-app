import type { Reminder } from '../../domain/entities/reminder.entity';
import type { ReminderRepository } from '../../domain/repositories/reminder.repository';

/**
 * Lista los recordatorios de la garantía indicada.
 *
 * Devuelve directamente el resultado del repositorio: no comprueba si la
 * garantía existe (un identificador sin coincidencias produce el array
 * vacío que devuelve el puerto) ni añade ordenamiento, filtros ni
 * paginación.
 */
export class ListRemindersByWarrantyUseCase {
  private readonly reminderRepository: ReminderRepository;

  constructor(reminderRepository: ReminderRepository) {
    this.reminderRepository = reminderRepository;
  }

  async execute(warrantyId: string): Promise<readonly Reminder[]> {
    return this.reminderRepository.findByWarrantyId(warrantyId);
  }
}
