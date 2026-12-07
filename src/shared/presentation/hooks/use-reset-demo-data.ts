import { useQueryClient } from '@tanstack/react-query';

import { useDependencies } from '@/shared/presentation/providers/dependencies';

/**
 * Restaura los datos de ejemplo (SPEC 11): re-siembra la base demo e
 * invalida TODAS las consultas para que Resumen, Compras y Detalle
 * vuelvan al estado del prototipo.
 */
export function useResetDemoData() {
  const { resetDemoData } = useDependencies();
  const queryClient = useQueryClient();

  return async (): Promise<void> => {
    resetDemoData();
    await queryClient.invalidateQueries();
  };
}
