import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QueryKeys } from '@/shared/presentation/constants/query-keys';
import { useDependencies } from '@/shared/presentation/providers/dependencies';
import type { SettingsChanges } from '@/settings/domain/entities/settings.entity';

/**
 * Actualiza la configuración (SPEC 11) e invalida la consulta de ajustes:
 * el tema, la moneda y los avisos reaccionan en toda la app sin recargar.
 */
export function useUpdateSettings() {
  const { updateSettings } = useDependencies();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (changes: SettingsChanges) => updateSettings.execute(changes),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [QueryKeys.settings] });
    },
  });
}
