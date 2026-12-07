import type {
  ListPurchaseItemsUseCase,
  PurchaseItem,
} from '../../../products/application/use-cases/list-purchase-items.use-case';
import type { ReminderRepository } from '../../../reminders/domain/repositories/reminder.repository';
import type { SettingsRepository } from '../../../settings/domain/repositories/settings.repository';
import type { Clock } from '../../../shared/domain/services/clock';
import { daysBetween } from '../../../shared/domain/value-objects/iso-date.vo';
import { createMoney, type Money } from '../../../shared/domain/value-objects/money.vo';

/** Resumen del dashboard de garantías (SPEC 11). */
export interface DashboardSummary {
  readonly totalCount: number;
  /** Compras no vencidas: activas + por vencer. */
  readonly activeCount: number;
  /** Suma de precios de las compras no vencidas. */
  readonly protectedAmount: Money;
  readonly activeWarranties: number;
  readonly expiringWarranties: number;
  readonly expiredWarranties: number;
  readonly expiringThisMonth: number;
  readonly remindersNext30Days: number;
  readonly upcoming: readonly PurchaseItem[];
}

/** Máximo de próximos vencimientos que devuelve el resumen. */
const MAX_UPCOMING = 5;

/** Ventana de avisos futuros, en días. */
const REMINDERS_WINDOW_DAYS = 30;

/**
 * Calcula el resumen del dashboard a partir del listado de compras
 * (SPEC 11).
 *
 * Reglas:
 * - Excluye las compras vencidas del dinero protegido.
 * - `expiringThisMonth` cuenta los vencimientos cuyo `endDate` cae en el
 *   mes de hoy y no han vencido todavía.
 * - `remindersNext30Days` cuenta los recordatorios `scheduled` cuyo
 *   `fireAt` es futuro y está a 30 días o menos.
 * - `upcoming` son como máximo 5 compras no vencidas, en el orden del
 *   listado (días restantes ascendente).
 * - Reutiliza `ListPurchaseItemsUseCase`: una sola fuente para el ensamblado
 *   de filas y sus estados derivados.
 */
/** Dependencias de `GetWarrantyDashboardUseCase`. */
export interface GetWarrantyDashboardUseCaseDependencies {
  readonly listPurchaseItems: ListPurchaseItemsUseCase;
  readonly reminderRepository: ReminderRepository;
  readonly settingsRepository: SettingsRepository;
  readonly clock: Clock;
}

export class GetWarrantyDashboardUseCase {
  private readonly listPurchaseItems: ListPurchaseItemsUseCase;
  private readonly reminderRepository: ReminderRepository;
  private readonly settingsRepository: SettingsRepository;
  private readonly clock: Clock;

  constructor({
    listPurchaseItems,
    reminderRepository,
    settingsRepository,
    clock,
  }: GetWarrantyDashboardUseCaseDependencies) {
    this.listPurchaseItems = listPurchaseItems;
    this.reminderRepository = reminderRepository;
    this.settingsRepository = settingsRepository;
    this.clock = clock;
  }

  async execute(): Promise<DashboardSummary> {
    const today = this.clock.today();
    const [items, settings, reminders] = await Promise.all([
      this.listPurchaseItems.execute(),
      this.settingsRepository.get(),
      this.reminderRepository.findAll(),
    ]);

    const active = items.filter((item) => item.status === 'active');
    const expiring = items.filter((item) => item.status === 'expiring');
    const expired = items.filter((item) => item.status === 'expired');
    // Filtra conservando el orden del listado (no vencidas primero, días
    // restantes ascendente): este prefijo es ya la lista de próximos.
    const notExpired = items.filter((item) => item.status !== 'expired');

    const currentMonth = today.slice(0, 7);
    const expiringThisMonth = items.filter(
      (item) => item.daysLeft >= 0 && item.warranty.endDate.slice(0, 7) === currentMonth,
    ).length;

    const remindersNext30Days = reminders.filter((reminder) => {
      if (reminder.status !== 'scheduled') {
        return false;
      }
      const daysToFire = daysBetween(today, reminder.fireAt);
      return daysToFire > 0 && daysToFire <= REMINDERS_WINDOW_DAYS;
    }).length;

    // Dinero protegido: solo compras no vencidas (la moneda, la de la
    // primera con precio; sin compras, la configurada en ajustes).
    let protectedCents = 0;
    let currency = settings.currency;
    for (const item of notExpired) {
      if (item.product.purchasePrice !== undefined) {
        protectedCents += item.product.purchasePrice.amountCents;
        currency = item.product.purchasePrice.currency;
      }
    }

    return {
      totalCount: items.length,
      activeCount: notExpired.length,
      protectedAmount: createMoney(protectedCents, currency),
      activeWarranties: active.length,
      expiringWarranties: expiring.length,
      expiredWarranties: expired.length,
      expiringThisMonth,
      remindersNext30Days,
      upcoming: notExpired.slice(0, MAX_UPCOMING),
    };
  }
}
