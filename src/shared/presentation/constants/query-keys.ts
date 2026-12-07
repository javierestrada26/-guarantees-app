/**
 * Claves de React Query de la app (SPEC 11). Centralizadas para que las
 * mutaciones invaliden exactamente lo que consumen las pantallas.
 */
export const QueryKeys = {
  warrantyDashboard: 'warranty-dashboard',
  purchaseItems: 'purchase-items',
  purchaseDetails: (id: string) => ['purchase-details', id] as const,
  settings: 'settings',
  categories: 'categories',
  stores: 'stores',
} as const;
