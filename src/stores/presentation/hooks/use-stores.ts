import { useQuery } from '@tanstack/react-query';

import { QueryKeys } from '@/shared/presentation/constants/query-keys';
import { useDependencies } from '@/shared/presentation/providers/dependencies';

/** Tiendas registradas para los chips de filtro (SPEC 11). */
export function useStores() {
  const { listStores } = useDependencies();

  return useQuery({
    queryKey: [QueryKeys.stores],
    queryFn: () => listStores.execute(),
  });
}
