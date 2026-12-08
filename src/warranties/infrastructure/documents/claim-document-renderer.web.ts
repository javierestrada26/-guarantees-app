import type { ClaimDocument } from '@/warranties/application/use-cases/generate-claim-document.use-case';
import type { ClaimDocumentRenderer } from '@/warranties/application/ports/claim-document-renderer';

/**
 * `ClaimDocumentRenderer` web (SPEC 13): la alternativa de impresión
 * del navegador.
 *
 * Los navegadores no tienen share sheet de PDF: el documento se carga
 * en un iframe oculto y se abre el diálogo de impresión nativo, donde
 * el usuario puede imprimir o guardar como PDF. El HTML nunca viaja a
 * ningún servicio externo.
 */
export class BrowserPrintClaimDocumentRenderer implements ClaimDocumentRenderer {
  async render(claimDocument: ClaimDocument): Promise<void> {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.display = 'none';
    frame.srcdoc = claimDocument.html;
    document.body.appendChild(frame);

    // Espera al documento antes de imprimir (con tope defensivo).
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      frame.addEventListener('load', done);
      setTimeout(done, 500);
    });

    const target = frame.contentWindow;
    if (target !== null) {
      target.focus();
      target.print();
    }

    // El diálogo de impresión es modal: la limpieza ocurre al cerrarlo.
    setTimeout(() => frame.remove(), 1000);
  }
}

/** Fábrica del adaptador web; la usa el composition root. */
export function createClaimDocumentRenderer(): ClaimDocumentRenderer {
  return new BrowserPrintClaimDocumentRenderer();
}
