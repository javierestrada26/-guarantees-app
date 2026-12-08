import {
  buildWarrantyRemindersPlan,
  createReminder,
  type Reminder,
} from '../../domain/entities/reminder.entity';
import type { ReminderRepository } from '../../domain/repositories/reminder.repository';
import type { Warranty } from '../../../warranties/domain/entities/warranty.entity';
import type { WarrantyRepository } from '../../../warranties/domain/repositories/warranty.repository';
import type { ProductRepository } from '../../../products/domain/repositories/product.repository';
import type { StoreRepository } from '../../../stores/domain/repositories/store.repository';
import type { SettingsRepository } from '../../../settings/domain/repositories/settings.repository';
import type { Clock } from '../../../shared/domain/services/clock';
import type { IdGenerator } from '../../../shared/domain/services/id-generator';
import type { NotificationScheduler } from '../../domain/services/notification-scheduler';
import type { TransactionManager } from '../../../shared/application/ports/transaction-manager';
import {
  resolveReminderNotificationContext,
  scheduleReminderNotification,
  type ReminderNotificationContext,
  type ScheduledReminderResult,
} from '../services/reminder-notifications';
import { NotFoundError } from '../../../shared/application/errors/application.errors';

export type { ScheduledReminderResult } from '../services/reminder-notifications';

/**
 * Planifica los recordatorios de una garantía a partir de los offsets de
 * `Settings.reminderOffsetsDays` y programa sus notificaciones (SPEC 13).
 *
 * Estrategia de compensación —base primero, notificaciones después—:
 *
 * 1. Dentro de `TransactionManager.runInTransaction` se hacen todas las
 *    comprobaciones y escrituras: un fallo intermedio no deja una parte
 *    del plan creada (el rollback lo decide el adaptador del puerto).
 *
 * 2. DESPUÉS del commit, y solo si hay recordatorios nuevos, se consulta
 *    el permiso una vez y se programa cada notificación (mejor esfuerzo):
 *    - Permiso denegado → el recordatorio ya guardado queda SIN
 *      `notificationId` y `notificationScheduled: false`.
 *    - Programación fallida → igual: el error técnico no cruza a la UI.
 *    - Éxito → se persiste el `notificationId` opaco y
 *      `notificationScheduled: true`.
 *
 * Reglas de la fase transaccional:
 * - Lanza `NotFoundError` si la garantía no existe.
 * - Si `Settings.notificationsEnabled` es `false`, devuelve `[]` sin
 *   consultar recordatorios ni crear nada.
 * - Omite los offsets que ya existen en cualquier estado (`scheduled`,
 *   `sent` o `cancelled`).
 * - Conserva el orden y los duplicados restantes de
 *   `Settings.reminderOffsetsDays` dentro de esta misma ejecución.
 * - `buildWarrantyRemindersPlan` además omite los offsets con
 *   `fireAt <= today` (una fecha pasada nunca se programa).
 * - Genera un `id` por recordatorio nuevo con `IdGenerator`, construye
 *   cada entidad con `createReminder` y la guarda secuencialmente.
 * - Un error de la fase transaccional interrumpe la operación y llega
 *   al llamador sin fallback; los errores de la fase de notificaciones
 *   NUNCA: se traducen al resultado explícito.
 *
 * Nota: cuando este caso de uso se compone DENTRO de la transacción de
 * `RegisterPurchaseUseCase`, la fase de notificaciones ocurre antes del
 * commit exterior (la transacción se une a la externa). El riesgo
 * residual —notificaciones huérfanas si el commit exterior falla
 * después— es asumido y documentado: el resto de ese commit casi no
 * puede fallar tras los recordatorios y la cancelación posterior limpia
 * las notificaciones por su id persistido.
 */
/** Dependencias de `ScheduleWarrantyRemindersUseCase`. */
export interface ScheduleWarrantyRemindersUseCaseDependencies {
  readonly warrantyRepository: WarrantyRepository;
  readonly reminderRepository: ReminderRepository;
  readonly productRepository: ProductRepository;
  readonly storeRepository: StoreRepository;
  readonly settingsRepository: SettingsRepository;
  readonly notificationScheduler: NotificationScheduler;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
  readonly transactionManager: TransactionManager;
}

export class ScheduleWarrantyRemindersUseCase {
  private readonly warrantyRepository: WarrantyRepository;
  private readonly reminderRepository: ReminderRepository;
  private readonly productRepository: ProductRepository;
  private readonly storeRepository: StoreRepository;
  private readonly settingsRepository: SettingsRepository;
  private readonly notificationScheduler: NotificationScheduler;
  private readonly clock: Clock;
  private readonly idGenerator: IdGenerator;
  private readonly transactionManager: TransactionManager;

  constructor({
    warrantyRepository,
    reminderRepository,
    productRepository,
    storeRepository,
    settingsRepository,
    notificationScheduler,
    clock,
    idGenerator,
    transactionManager,
  }: ScheduleWarrantyRemindersUseCaseDependencies) {
    this.warrantyRepository = warrantyRepository;
    this.reminderRepository = reminderRepository;
    this.productRepository = productRepository;
    this.storeRepository = storeRepository;
    this.settingsRepository = settingsRepository;
    this.notificationScheduler = notificationScheduler;
    this.clock = clock;
    this.idGenerator = idGenerator;
    this.transactionManager = transactionManager;
  }

  async execute(warrantyId: string): Promise<readonly ScheduledReminderResult[]> {
    // (1) Base primero: todo lo transaccional junto.
    const base = await this.transactionManager.runInTransaction(async () => {
      const warranty = await this.warrantyRepository.findById(warrantyId);
      if (warranty === null) {
        throw new NotFoundError('Warranty', warrantyId);
      }

      const settings = await this.settingsRepository.get();
      if (!settings.notificationsEnabled) {
        return { created: [] as readonly Reminder[], warranty, today: '' };
      }

      // Offsets ya presentes en cualquier estado: no se replanifican.
      const existing = await this.reminderRepository.findByWarrantyId(warrantyId);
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

      return { created, warranty, today };
    });

    // (2) Notificaciones después: mejor esfuerzo con resultado explícito.
    return this.scheduleNotifications(base.created, base.warranty, base.today);
  }

  private async scheduleNotifications(
    created: readonly Reminder[],
    warranty: Warranty,
    today: string,
  ): Promise<readonly ScheduledReminderResult[]> {
    if (created.length === 0) {
      return [];
    }

    // El permiso se consulta antes de cada operación relevante (el
    // usuario puede revocarlo tras la primera concesión). Un fallo de la
    // consulta se trata como denegación: nunca bloquea.
    let permissionGranted = false;
    try {
      permissionGranted = await this.notificationScheduler.requestPermission();
    } catch {
      permissionGranted = false;
    }
    if (!permissionGranted) {
      return created.map((reminder) => ({ reminder, notificationScheduled: false }));
    }

    const context: ReminderNotificationContext | null =
      await resolveReminderNotificationContext(
        {
          productRepository: this.productRepository,
          storeRepository: this.storeRepository,
        },
        warranty,
      );
    if (context === null) {
      return created.map((reminder) => ({ reminder, notificationScheduled: false }));
    }

    const results: ScheduledReminderResult[] = [];
    for (const reminder of created) {
      results.push(
        await scheduleReminderNotification(
          {
            notificationScheduler: this.notificationScheduler,
            reminderRepository: this.reminderRepository,
          },
          reminder,
          context,
          today,
        ),
      );
    }
    return results;
  }
}
