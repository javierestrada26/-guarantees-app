import { useQuery } from '@tanstack/react-query';

import { QueryKeys } from '@/shared/presentation/constants/query-keys';
import { useDependencies } from '@/shared/presentation/providers/dependencies';
import type { PurchaseItemFilters } from '@/products/application/use-cases/list-purchase-items.use-case';

/**
 * Listado de compras con filtros (SPEC 11). La clave incluye los filtros:
 * cambiarlos dispara una nueva consulta contra el caso de uso.
 */
export function usePurchaseItems(filters: PurchaseItemFilters) {
  const { listPurchaseItems } = useDependencies();

  return useQuery({
    queryKey: [QueryKeys.purchaseItems, filters],
    queryFn: () => listPurchaseItems.execute(filters),
  });
}
