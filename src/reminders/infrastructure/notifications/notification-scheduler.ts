import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

import type { IsoDate } from '@/shared/domain/value-objects/iso-date.vo';
import type {
  NotificationScheduler,
  ReminderNotificationInput,
} from '@/reminders/domain/services/notification-scheduler';

/** Canal de Android para los avisos de garantía. */
const CHANNEL_ID = 'recordatorios';

/**
 * Hora local de disparo: los avisos de garantía no requieren exactitud
 * al segundo (riesgo documentado), así que se lanzan a media mañana.
 */
const NOTIFICATION_HOUR = 10;

/** Meses abreviados para el copy del aviso (sin dependencias de UI). */
const SHORT_MONTHS = [
  'ene', 'feb', 'mar', 'abr', 'may', 'jun',
  'jul', 'ago', 'sep', 'oct', 'nov', 'dic',
] as const;

function formatForCopy(date: IsoDate): string {
  const [year, month, day] = date.split('-');
  return `${Number(day)} ${SHORT_MONTHS[Number(month) - 1]!} ${year}`;
}

/** Fecha de pared local a la hora de disparo elegida. */
function toTriggerDate(fireAt: IsoDate): Date {
  const [year, month, day] = fireAt.split('-').map(Number);
  return new Date(year!, month! - 1, day!, NOTIFICATION_HOUR, 0, 0, 0);
}

/**
 * `NotificationScheduler` real en Android e iOS (SPEC 13):
 * `expo-notifications` con notificaciones locales.
 *
 * - El disparo usa un trigger de FECHA de pared con entrega
 *   `bestEffort` (la de fábrica): no se solicita
 *   `SCHEDULE_EXACT_ALARM` y el sistema puede entregar el aviso un
 *   poco después sin permisos sensibles.
 * - El `notificationId` que devuelve `scheduleNotificationAsync` es el
 *   identificador opaco que el dominio persiste.
 */
export class ExpoNotificationScheduler implements NotificationScheduler {
  async requestPermission(): Promise<boolean> {
    const permission = await Notifications.requestPermissionsAsync();
    return permission.granted;
  }

  async schedule(input: ReminderNotificationInput): Promise<string> {
    await this.ensureChannel();
    return Notifications.scheduleNotificationAsync({
      content: {
        title: `Vence la garantía de ${input.productName}`,
        body:
          `Vence el ${formatForCopy(input.warrantyEndDate)}.` +
          (input.storeName !== null ? ` Tienda: ${input.storeName}.` : ''),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: toTriggerDate(input.fireAt) },
    });
  }

  async cancel(notificationId: string): Promise<void> {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  }

  /** Android exige un canal para presentar las notificaciones. */
  private async ensureChannel(): Promise<void> {
    if (Platform.OS !== 'android') {
      return;
    }
    const existing = await Notifications.getNotificationChannelAsync(CHANNEL_ID);
    if (existing !== null) {
      return;
    }
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Recordatorios de garantías',
      importance: Notifications.AndroidImportance.DEFAULT,
      sound: null,
    });
  }
}

let foregroundConfigured = false;

/**
 * Configura el handler de notificaciones en primer plano (SPEC 13):
 * con la app abierta, el aviso se presenta como banner y en la bandeja
 * en lugar de perderse en silencio.
 */
export function configureNotifications(): void {
  if (foregroundConfigured) {
    return;
  }
  foregroundConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/** Fábrica del adaptador nativo; la usa el composition root. */
export function createNotificationScheduler(): NotificationScheduler {
  return new ExpoNotificationScheduler();
}
