import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QueryKeys } from '@/shared/presentation/constants/query-keys';
import { useDependencies } from '@/shared/presentation/providers/dependencies';

/**
 * Adjunta el recibo simulado de una compra (SPEC 11): crea el adjunto con
 * `CreateAttachmentUseCase` (sin tocar archivos reales) e invalida el
 * detalle para que la tarjeta del recibo aparezca.
 */
export function useAttachReceipt() {
  const { createAttachment } = useDependencies();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (productId: string) =>
      createAttachment.execute({
        ownerType: 'product',
        ownerId: productId,
        kind: 'receipt',
        fileName: `recibo-${productId}.jpg`,
        fileUri: `demo://receipts/${productId}.jpg`,
        mimeType: 'image/jpeg',
        sizeBytes: 204800,
      }),
    onSuccess: async (_attachment, productId) => {
      await queryClient.invalidateQueries({
        queryKey: QueryKeys.purchaseDetails(productId),
      });
    },
  });
}
