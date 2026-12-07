import {
  createReminder,
  type Reminder,
} from '../../domain/entities/reminder.entity';
import type { ReminderRepository } from '../../domain/repositories/reminder.repository';
import type { WarrantyRepository } from '../../../warranties/domain/repositories/warranty.repository';
import { CancelReminderUseCase } from './cancel-reminder.use-case';
import type { Clock } from '../../../shared/domain/services/clock';
import {
  ConflictError,
  NotFoundError,
} from '../../../shared/application/errors/application.errors';
/** Datos del interruptor de un aviso (SPEC 11). */
export interface SetReminderEnabledInput {
  readonly reminderId: string;
  readonly enabled: boolean;
}

/**
 * Activa o desactiva el aviso de una garantía (SPEC 11).
 *
 * Reglas:
 * - Lanza `NotFoundError` si el recordatorio no existe.
 * - Desactiva con `CancelReminderUseCase` (que permite cancelar filas en
 *   cualquier estado, incluida una ya cancelada).
 * - Reactiva construyendo un recordatorio VÁLIDO con la factoría del
 *   dominio: recalcula `fireAt` como `Warranty.endDate - offsetDays`.
 * - La reactivación conserva la identidad de la fila (mismo id): el
 *   interruptor es un cambio de estado, no una fila nueva, para no acumular
 *   recordatorios cancelados por cada cambio.
 * - Solo reactiva si `fireAt > today`: una fecha pasada lanza un error de
 *   aplicación (`ConflictError` con el mensaje de la referencia).
 * - Reactivar una fila ya `scheduled` es idempotente: la devuelve tal cual.
 * - Un fallo interrumpe la operación y llega al llamador sin envolver.
 */
/** Dependencias de `SetReminderEnabledUseCase`. */
export interface SetReminderEnabledUseCaseDependencies {
  readonly reminderRepository: ReminderRepository;
  readonly warrantyRepository: WarrantyRepository;
  /** Contrato estructural: cualquier doble con `execute` sirve en pruebas. */
  readonly cancelReminder: Pick<CancelReminderUseCase, 'execute'>;
  readonly clock: Clock;
}

export class SetReminderEnabledUseCase {
  private readonly reminderRepository: ReminderRepository;
  private readonly warrantyRepository: WarrantyRepository;
  private readonly cancelReminder: Pick<CancelReminderUseCase, 'execute'>;
  private readonly clock: Clock;

  constructor({
    reminderRepository,
    warrantyRepository,
    cancelReminder,
    clock,
  }: SetReminderEnabledUseCaseDependencies) {
    this.reminderRepository = reminderRepository;
    this.warrantyRepository = warrantyRepository;
    this.cancelReminder = cancelReminder;
    this.clock = clock;
  }

  async execute(input: SetReminderEnabledInput): Promise<Reminder> {
    const reminder = await this.reminderRepository.findById(input.reminderId);
    if (reminder === null) {
      throw new NotFoundError('Reminder', input.reminderId);
    }

    if (!input.enabled) {
      // Desactiva con el caso de uso existente.
      return this.cancelReminder.execute(input.reminderId);
    }

    // Ya programado: idempotente.
    if (reminder.status === 'scheduled') {
      return reminder;
    }

    const warranty = await this.warrantyRepository.findById(reminder.warrantyId);
    if (warranty === null) {
      throw new NotFoundError('Warranty', reminder.warrantyId);
    }

    // Reactiva creando un recordatorio válido (fireAt recalculado).
    const reactivated = createReminder(
      {
        id: reminder.id,
        warrantyId: reminder.warrantyId,
        offsetDays: reminder.offsetDays,
        status: 'scheduled',
        createdAt: reminder.createdAt,
      },
      warranty.endDate,
    );

    if (reactivated.fireAt <= this.clock.today()) {
      throw new ConflictError('Esa fecha ya pasó.');
    }

    await this.reminderRepository.save(reactivated);
    return reactivated;
  }
}
