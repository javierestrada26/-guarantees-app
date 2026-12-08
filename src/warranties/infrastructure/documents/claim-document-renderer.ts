import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import type { ClaimDocument } from '@/warranties/application/use-cases/generate-claim-document.use-case';
import type { ClaimDocumentRenderer } from '@/warranties/application/ports/claim-document-renderer';

/**
 * `ClaimDocumentRenderer` real en Android e iOS (SPEC 13): genera el PDF
 * localmente con `expo-print` y lo comparte con `expo-sharing`.
 *
 * El documento nunca sale del dispositivo: el PDF se escribe en el
 * caché de la app y el share sheet del sistema entrega lo que el
 * usuario elija.
 */
export class ExpoClaimDocumentRenderer implements ClaimDocumentRenderer {
  async render(document: ClaimDocument): Promise<void> {
    // PDF local a partir del HTML: nada viaja a ningún servicio.
    const { uri } = await Print.printToFileAsync({ html: document.html });

    if (!(await Sharing.isAvailableAsync())) {
      throw new Error('Este dispositivo no permite compartir archivos.');
    }

    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: document.fileName,
      UTI: 'com.adobe.pdf',
    });
  }
}

/** Fábrica del adaptador nativo; la usa el composition root. */
export function createClaimDocumentRenderer(): ClaimDocumentRenderer {
  return new ExpoClaimDocumentRenderer();
}
