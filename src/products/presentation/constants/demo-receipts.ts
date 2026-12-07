import type { IsoDate } from '@/shared/domain/value-objects/iso-date.vo';

/**
 * Datos simulados de OCR (SPEC 11): los tres recibos del prototipo.
 *
 * La cámara usa siempre el primero; la galería cicla los tres.
 */
export interface DemoOcrReceipt {
  /** Nombre de tienda tal como aparece impreso (mayúsculas). */
  readonly store: string;
  readonly item: string;
  readonly date: IsoDate;
  /** Total en pesos, sin decimales. */
  readonly total: number;
}

export const DEMO_OCR_RECEIPTS: readonly DemoOcrReceipt[] = [
  { store: 'FALABELLA', item: 'Hervidor Oster', date: '2026-11-18', total: 34990 },
  { store: 'PARIS', item: 'Smart TV 55"', date: '2026-11-12', total: 429990 },
  { store: 'SODIMAC', item: 'Aspiradora', date: '2026-10-30', total: 119990 },
];

/** Duración de la lectura simulada, igual que el prototipo. */
export const READING_DURATION_MS = 1_700;
