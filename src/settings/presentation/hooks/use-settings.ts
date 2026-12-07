import { useQuery } from '@tanstack/react-query';

import { QueryKeys } from '@/shared/presentation/constants/query-keys';
import { useDependencies } from '@/shared/presentation/providers/dependencies';

/** Ajustes de la app (SPEC 11): moneda, tema, avisos y umbral. */
export function useSettings() {
  const { getSettings } = useDependencies();

  return useQuery({
    queryKey: [QueryKeys.settings],
    queryFn: () => getSettings.execute(),
  });
}
