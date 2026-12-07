import { useQuery } from '@tanstack/react-query';

import { QueryKeys } from '@/shared/presentation/constants/query-keys';
import { useDependencies } from '@/shared/presentation/providers/dependencies';

/**
 * Resumen de garantías (SPEC 11). React Query es el dueño del estado
 * asíncrono: la pantalla consume `isPending` / `isError` / `data`.
 */
export function useWarrantyDashboard() {
  const { getWarrantyDashboard } = useDependencies();

  return useQuery({
    queryKey: [QueryKeys.warrantyDashboard],
    queryFn: () => getWarrantyDashboard.execute(),
  });
}
