import { useMutation } from '@tanstack/react-query';

import { useDependencies } from '@/shared/presentation/providers/dependencies';
import type { ClaimDocument } from '@/warranties/application/use-cases/generate-claim-document.use-case';

/**
 * Exporta el documento de reclamación (SPEC 13): genera el HTML con el
 * caso de uso y lo entrega con el puerto —compartir PDF en nativo,
 * impresión del navegador en web. Devuelve el documento generado.
 */
export function useExportClaimDocument() {
  const { generateClaimDocument, claimDocumentRenderer } = useDependencies();

  return useMutation({
    mutationFn: async (productId: string): Promise<ClaimDocument> => {
      const document = await generateClaimDocument.execute(productId);
      await claimDocumentRenderer.render(document);
      return document;
    },
  });
}
