import {
  buildWarrantyRemindersPlan,
  createReminder,
  type Reminder,
} from '../../domain/entities/reminder.entity';
import type { ReminderRepository } from '../../domain/repositories/reminder.repository';
import type { Warranty } from '../../../warranties/domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../../warranties/domain/repositories/warranty.repository';
import type { SettingsRepository } from '../../../settings/domain/repositories/settings.repository';
import type { Clock } from '../../../shared/domain/services/clock';
import type { IdGenerator } from '../../../shared/domain/services/id-generator';
import type { TransactionManager } from '../../../shared/application/ports/transaction-manager';
import { NotFoundError } from '../../../shared/application/errors/application.errors';

/**
 * Planifica los recordatorios de una garantía a partir de los offsets de
 * `Settings.reminderOffsetsDays`.
 *
 * Toda la operación (comprobaciones, plan y escrituras) se ejecuta dentro
 * de una única llamada a `TransactionManager.runInTransaction`: un fallo
 * intermedio no deja una parte del plan creada (el rollback lo decide el
 * adaptador del puerto).
 *
 * Reglas:
 * - Lanza `NotFoundError` si la garantía no existe.
 * - Si `Settings.notificationsEnabled` es `false`, devuelve `[]` sin
 *   consultar recordatorios ni crear nada: respetar la preferencia del
 *   usuario evita persistir avisos que no se lanzarán.
 * - Omite los offsets que ya existen en cualquier estado (`scheduled`,
 *   `sent` o `cancelled`): evita duplicar avisos y conserva el historial
 *   de enviados y cancelados.
 * - Conserva el orden y los duplicados restantes de
 *   `Settings.reminderOffsetsDays` dentro de esta misma ejecución.
 * - Construye el plan con `buildWarrantyRemindersPlan`, que además omite
 *   los offsets con `fireAt <= today` (ya vencidos).
 * - Obtiene una única fecha con `Clock.today()`, usada como `createdAt`
 *   de los recordatorios y para el cálculo de offsets pasados.
 * - Genera un `id` por recordatorio nuevo con `IdGenerator`, construye
 *   cada entidad con `createReminder` y la guarda secuencialmente.
 * - `notificationId` queda sin asignar (la programación real de
 *   notificaciones es una spec futura) y no se modifican los
 *   recordatorios existentes.
 * - Devuelve exclusivamente los recordatorios creados en esta ejecución;
 *   si el plan queda vacío, no genera identificadores ni ejecuta `save`.
 * - Un error interrumpe la operación y llega al llamador sin fallback.
 */
/** Dependencias de `ScheduleWarrantyRemindersUseCase`. */
export interface ScheduleWarrantyRemindersUseCaseDependencies {
  readonly warrantyRepository: WarrantyRepository;
  readonly reminderRepository: ReminderRepository;
  readonly settingsRepository: SettingsRepository;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
  readonly transactionManager: TransactionManager;
}

export class ScheduleWarrantyRemindersUseCase {
  private readonly warrantyRepository: WarrantyRepository;
  private readonly reminderRepository: ReminderRepository;
  private readonly settingsRepository: SettingsRepository;
  private readonly clock: Clock;
  private readonly idGenerator: IdGenerator;
  private readonly transactionManager: TransactionManager;

  constructor({
    warrantyRepository,
    reminderRepository,
    settingsRepository,
    clock,
    idGenerator,
    transactionManager,
  }: ScheduleWarrantyRemindersUseCaseDependencies) {
    this.warrantyRepository = warrantyRepository;
    this.reminderRepository = reminderRepository;
    this.settingsRepository = settingsRepository;
    this.clock = clock;
    this.idGenerator = idGenerator;
    this.transactionManager = transactionManager;
  }

  async execute(warrantyId: string): Promise<readonly Reminder[]> {
    return this.transactionManager.runInTransaction(async () => {
      const warranty = await this.warrantyRepository.findById(warrantyId);
      if (warranty === null) {
        throw new NotFoundError('Warranty', warrantyId);
      }

      const settings = await this.settingsRepository.get();
      if (!settings.notificationsEnabled) {
        return [];
      }

      // Offsets ya presentes en cualquier estado: no se replanifican.
      const existing = await this.reminderRepository.findByWarrantyId(
        warrantyId,
      );
      const existingOffsets = new Set(
        existing.map((reminder) => reminder.offsetDays),
      );
      const pendingOffsets = settings.reminderOffsetsDays.filter(
        (offsetDays) => !existingOffsets.has(offsetDays),
      );

      // Una única fecha: createdAt de los nuevos y umbral de vencidos.
      const today = this.clock.today();
      const plan = buildWarrantyRemindersPlan({
        warrantyId,
        warrantyEndDate: warranty.endDate,
        reminderOffsetsDays: pendingOffsets,
        today,
        createdAt: today,
      });

      const created: Reminder[] = [];
      for (const planned of plan) {
        const reminder = createReminder(
          {
            id: this.idGenerator.generate(),
            warrantyId: planned.warrantyId,
            offsetDays: planned.offsetDays,
            status: planned.status,
            createdAt: planned.createdAt,
          },
          warranty.endDate,
        );
        await this.reminderRepository.save(reminder);
        created.push(reminder);
      }

      return created;
    });
  }
}
