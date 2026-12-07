import { create } from 'zustand';

/** Hoja superior activa. `'none'` cuando no hay ninguna. */
export type AppSheet = 'none' | 'extend' | 'claim-document';

/**
 * Overlays globales de la app (SPEC 11): hoja visible y toast activo.
 * Es el único store compartido; el resto de stores son por feature.
 */
export interface AppUiState {
  readonly sheet: AppSheet;
  readonly toast: string | null;
  openSheet: (sheet: Exclude<AppSheet, 'none'>) => void;
  closeSheet: () => void;
  /** Muestra un toast y lo auto-oculta (2,6 s, igual que el prototipo). */
  showToast: (message: string) => void;
  hideToast: () => void;
}

/** Duración del toast en pantalla. */
const TOAST_MS = 2_600;

/** Temporizador del toast activo (un solo toast a la vez). */
let toastTimer: ReturnType<typeof setTimeout> | null = null;

function clearToastTimer(): void {
  if (toastTimer !== null) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
}

export const useAppUiStore = create<AppUiState>()((set) => ({
  sheet: 'none',
  toast: null,
  openSheet: (sheet) => set({ sheet }),
  closeSheet: () => set({ sheet: 'none' }),
  showToast: (message) => {
    clearToastTimer();
    set({ toast: message });
    toastTimer = setTimeout(() => {
      set({ toast: null });
      toastTimer = null;
    }, TOAST_MS);
  },
  hideToast: () => {
    clearToastTimer();
    set({ toast: null });
  },
}));
