import { create } from 'zustand';

import type { WarrantyStatus } from '@/warranties/domain/entities/warranty.entity';

/**
 * Filtros efímeros del listado de Compras (SPEC 11).
 *
 * `null` en categoría/tienda equivale a «Todas»; `status: 'all'` no filtra.
 * Ningún dato de dominio vive aquí: el listado real lo sirve React Query
 * a partir de los casos de uso.
 */
export interface PurchaseFiltersState {
  readonly query: string;
  readonly categoryId: string | null;
  readonly storeId: string | null;
  readonly status: WarrantyStatus | 'all';
  setQuery: (query: string) => void;
  setCategory: (categoryId: string | null) => void;
  setStore: (storeId: string | null) => void;
  setStatus: (status: WarrantyStatus | 'all') => void;
  /** «Limpiar filtros»: restaura el estado inicial. */
  clear: () => void;
}

const INITIAL: Omit<
  PurchaseFiltersState,
  'setQuery' | 'setCategory' | 'setStore' | 'setStatus' | 'clear'
> = {
  query: '',
  categoryId: null,
  storeId: null,
  status: 'all',
};

export const usePurchaseFiltersStore = create<PurchaseFiltersState>()((set) => ({
  ...INITIAL,
  setQuery: (query) => set({ query }),
  setCategory: (categoryId) => set({ categoryId }),
  setStore: (storeId) => set({ storeId }),
  setStatus: (status) => set({ status }),
  clear: () => set(INITIAL),
}));
