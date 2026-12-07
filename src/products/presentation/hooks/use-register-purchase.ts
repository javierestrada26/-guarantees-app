import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QueryKeys } from '@/shared/presentation/constants/query-keys';
import { useDependencies } from '@/shared/presentation/providers/dependencies';
import type { RegisterPurchaseInput } from '@/products/application/use-cases/register-purchase.use-case';

/**
 * Registra una compra completa (SPEC 11) e invalida todo lo que depende del
 * catálogo: el listado, el resumen y las tiendas (el alta puede crear una).
 */
export function useRegisterPurchase() {
  const { registerPurchase } = useDependencies();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: RegisterPurchaseInput) => registerPurchase.execute(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [QueryKeys.purchaseItems] });
      await queryClient.invalidateQueries({ queryKey: [QueryKeys.warrantyDashboard] });
      await queryClient.invalidateQueries({ queryKey: [QueryKeys.stores] });
    },
  });
}
