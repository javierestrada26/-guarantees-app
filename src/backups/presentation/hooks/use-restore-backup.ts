import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useDependencies } from '@/shared/presentation/providers/dependencies';
import type { RestoreBackupResult } from '@/backups/application/use-cases/restore-backup.use-case';

/**
 * Restaura un respaldo (SPEC 13): `RestoreBackupUseCase` abre el
 * selector de archivos de la plataforma, valida el documento y —solo
 * si se restauró— reemplaza TODOS los datos actuales, incluidos los
 * ajustes. La invalidación es completa por la misma razón que la
 * restauración de datos de ejemplo: cada pantalla debe releer la base.
 *
 * Un fallo de validación llega como `BackupFileInvalidError` con el
 * mensaje canónico `Archivo JSON no válido`; la UI lo muestra tal cual.
 */
export function useRestoreBackup() {
  const { restoreBackup } = useDependencies();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (): Promise<RestoreBackupResult> => {
      const result = await restoreBackup.execute();
      if (result.restored) {
        // El respaldo reemplazó todo: ninguna consulta cacheada sigue
        // siendo vigente.
        await queryClient.invalidateQueries();
      }
      return result;
    },
  });
}
