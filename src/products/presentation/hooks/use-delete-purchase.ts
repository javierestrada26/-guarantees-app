import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QueryKeys } from '@/shared/presentation/constants/query-keys';
import { useDependencies } from '@/shared/presentation/providers/dependencies';
import type { DeletePurchaseResult } from '@/products/application/use-cases/delete-purchase-with-files.use-case';

/**
 * Elimina el agregado de una compra CON sus archivos físicos (SPEC 13)
 * e invalida lo que depende de la lista de compras: el listado y el
 * resumen.
 *
 * El resultado informa cuántos archivos no pudieron borrarse: la UI
 * decide el mensaje sin conocer el almacenamiento.
 */
export function useDeletePurchase() {
  const { deletePurchaseWithFiles } = useDependencies();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (productId: string) => deletePurchaseWithFiles.execute(productId),
    onSuccess: async (_result: DeletePurchaseResult) => {
      await queryClient.invalidateQueries({ queryKey: [QueryKeys.purchaseItems] });
      await queryClient.invalidateQueries({ queryKey: [QueryKeys.warrantyDashboard] });
    },
  });
}
