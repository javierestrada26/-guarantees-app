import type { NotificationScheduler } from '@/reminders/domain/services/notification-scheduler';

/**
 * `NotificationScheduler` web (SPEC 13): DEGRADACIÓN EXPLÍCITA.
 *
 * Los navegadores no soportan notificaciones programadas persistentes:
 * una pestaña cerrada no puede disparar avisos futuros y no hay API de
 * calendario persistente. Por eso:
 *
 * - `requestPermission` responde `false`: nunca se simula un permiso
 *   que no llevaría a nada («no se simula una notificación exitosa»).
 * - `schedule` lanza: el caso de uso lo traduce a
 *   `notificationScheduled: false` y la UI informa «Recordatorio
 *   guardado sin notificación del sistema».
 * - El recordatorio SIEMPRE se guarda: el aviso dentro de la app
 *   (resumen, detalle) sigue siendo útil.
 */
export class NoopNotificationScheduler implements NotificationScheduler {
  async requestPermission(): Promise<boolean> {
    return false;
  }

  async schedule(): Promise<string> {
    throw new Error('Este navegador no soporta notificaciones programadas persistentes.');
  }

  async cancel(): Promise<void> {
    // Nunca hubo un schedule exitoso: no hay nada que cancelar.
  }
}

/**
 * Handler en primer plano (SPEC 13): en web no hay notificaciones que
 * presentar; la degradación es explícita y no registra nada.
 */
export function configureNotifications(): void {
  // Nada que configurar: la app no afirma tener notificaciones en web.
}

/** Fábrica del adaptador web; la usa el composition root. */
export function createNotificationScheduler(): NotificationScheduler {
  return new NoopNotificationScheduler();
}
