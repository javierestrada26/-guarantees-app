import { useQueryClient } from '@tanstack/react-query';

import { useDependencies } from '@/shared/presentation/providers/dependencies';

/**
 * Restaura los datos de ejemplo (SPEC 12): reemplaza las compras
 * existentes con las ocho del prototipo sobre la base real e invalida
 * TODAS las consultas para que Resumen, Compras y Detalle reflejen el
 * estado restaurado.
 */
export function useResetDemoData() {
  const { resetToDemoData } = useDependencies();
  const queryClient = useQueryClient();

  return async (): Promise<void> => {
    await resetToDemoData.execute();
    await queryClient.invalidateQueries();
  };
}
