import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QueryKeys } from '@/shared/presentation/constants/query-keys';
import { useDependencies } from '@/shared/presentation/providers/dependencies';
import type { SetReminderEnabledResult } from '@/reminders/application/use-cases/set-reminder-enabled.use-case';

interface SetReminderVariables {
  readonly productId: string;
  readonly reminderId: string;
  readonly enabled: boolean;
}

/**
 * Activa o desactiva el aviso de una garantía (SPEC 11, notificaciones en
 * SPEC 13) e invalida el detalle (la fila del interruptor) y el resumen
 * (el conteo de avisos de los próximos 30 días).
 *
 * El resultado informa el estado de la notificación del sistema: la UI
 * decide el mensaje («sin notificación del sistema», riesgo de
 * cancelación fallida) sin conocer el adaptador.
 */
export function useSetReminderEnabled() {
  const { setReminderEnabled } = useDependencies();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: SetReminderVariables) =>
      setReminderEnabled.execute({
        reminderId: variables.reminderId,
        enabled: variables.enabled,
      }),
    onSuccess: async (_result: SetReminderEnabledResult, variables) => {
      await queryClient.invalidateQueries({
        queryKey: QueryKeys.purchaseDetails(variables.productId),
      });
      await queryClient.invalidateQueries({ queryKey: [QueryKeys.warrantyDashboard] });
    },
  });
}
