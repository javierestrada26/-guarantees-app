import { useQuery } from '@tanstack/react-query';

import { QueryKeys } from '@/shared/presentation/constants/query-keys';
import { useDependencies } from '@/shared/presentation/providers/dependencies';

/** Catálogo de categorías para los chips de filtro (SPEC 11). */
export function useCategories() {
  const { listCategories } = useDependencies();

  return useQuery({
    queryKey: [QueryKeys.categories],
    queryFn: () => listCategories.execute(),
  });
}
