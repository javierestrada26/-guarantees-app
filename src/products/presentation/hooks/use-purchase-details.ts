import { useQuery } from '@tanstack/react-query';

import { QueryKeys } from '@/shared/presentation/constants/query-keys';
import { useDependencies } from '@/shared/presentation/providers/dependencies';

/**
 * Detalle de una compra (SPEC 11). La clave incluye el id: cada producto
 * tiene su propia caché y las mutaciones invalidan solo la suya.
 */
export function usePurchaseDetails(productId: string) {
  const { getPurchaseDetails } = useDependencies();

  return useQuery({
    queryKey: QueryKeys.purchaseDetails(productId),
    queryFn: () => getPurchaseDetails.execute(productId),
  });
}
