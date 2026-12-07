import { create } from 'zustand';

/**
 * Preferencia visual de meses por defecto para nuevas compras (SPEC 11).
 *
 * Vive en un store —no en `Settings`— porque añadir `defaultWarrantyMonths`
 * a la entidad está fuera de alcance de esta spec.
 */
export interface PurchaseFormPreferences {
  readonly defaultWarrantyMonths: 6 | 12 | 24 | 36;
}

export interface PurchaseFormPreferencesState extends PurchaseFormPreferences {
  setDefaultWarrantyMonths: (months: 6 | 12 | 24 | 36) => void;
}

const INITIAL: PurchaseFormPreferences = { defaultWarrantyMonths: 12 };

export const usePurchaseFormPreferencesStore =
  create<PurchaseFormPreferencesState>()((set) => ({
    ...INITIAL,
    setDefaultWarrantyMonths: (defaultWarrantyMonths) => set({ defaultWarrantyMonths }),
  }));
