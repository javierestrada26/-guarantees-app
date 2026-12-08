import { useMutation } from '@tanstack/react-query';

import { useDependencies } from '@/shared/presentation/providers/dependencies';
import type { CreateBackupResult } from '@/backups/application/use-cases/create-backup.use-case';

/**
 * Exporta un respaldo (SPEC 13): recolecta todas las entidades y los
 * ajustes con `CreateBackupUseCase` y entrega el JSON con el gateway de
 * plataforma —compartir en nativo, descarga en web. Solo lee datos:
 * no hay nada que invalidar.
 */
export function useCreateBackup() {
  const { createBackup } = useDependencies();

  return useMutation({
    mutationFn: async (): Promise<CreateBackupResult> => createBackup.execute(),
  });
}
