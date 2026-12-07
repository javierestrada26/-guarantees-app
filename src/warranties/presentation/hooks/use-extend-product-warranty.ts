import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QueryKeys } from '@/shared/presentation/constants/query-keys';
import { useDependencies } from '@/shared/presentation/providers/dependencies';
import type { ExtendWarrantyInput } from '@/warranties/application/use-cases/extend-product-warranty.use-case';

/**
 * Extiende la garantía de una compra (SPEC 11) e invalida el detalle, el
 * listado y el resumen: la cobertura cambia en las tres vistas.
 */
export function useExtendProductWarranty() {
  const { extendProductWarranty } = useDependencies();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: ExtendWarrantyInput) => extendProductWarranty.execute(input),
    onSuccess: async (_warranty, variables) => {
      await queryClient.invalidateQueries({
        queryKey: QueryKeys.purchaseDetails(variables.productId),
      });
      await queryClient.invalidateQueries({ queryKey: [QueryKeys.purchaseItems] });
      await queryClient.invalidateQueries({ queryKey: [QueryKeys.warrantyDashboard] });
    },
  });
}
