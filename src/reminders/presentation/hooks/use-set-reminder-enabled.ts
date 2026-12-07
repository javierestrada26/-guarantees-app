import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QueryKeys } from '@/shared/presentation/constants/query-keys';
import { useDependencies } from '@/shared/presentation/providers/dependencies';
import type { Reminder } from '@/reminders/domain/entities/reminder.entity';

interface SetReminderVariables {
  readonly productId: string;
  readonly reminderId: string;
  readonly enabled: boolean;
}

/**
 * Activa o desactiva el aviso de una garantía (SPEC 11) e invalida el
 * detalle (la fila del interruptor) y el resumen (el conteo de avisos de
 * los próximos 30 días).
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
    onSuccess: async (reminder: Reminder, variables) => {
      await queryClient.invalidateQueries({
        queryKey: QueryKeys.purchaseDetails(variables.productId),
      });
      await queryClient.invalidateQueries({ queryKey: [QueryKeys.warrantyDashboard] });
    },
  });
}
