import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QueryKeys } from '@/shared/presentation/constants/query-keys';
import { useDependencies } from '@/shared/presentation/providers/dependencies';

/**
 * Elimina el agregado de una compra (SPEC 11) e invalida lo que depende de
 * la lista de compras: el listado y el resumen.
 */
export function useDeletePurchase() {
  const { deleteProduct } = useDependencies();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (productId: string) => deleteProduct.execute(productId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [QueryKeys.purchaseItems] });
      await queryClient.invalidateQueries({ queryKey: [QueryKeys.warrantyDashboard] });
    },
  });
}
