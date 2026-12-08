import type { ClaimDocument } from '../use-cases/generate-claim-document.use-case';

/**
 * Puerto de aplicación: entrega del documento de reclamación (SPEC 13).
 *
 * Cada plataforma decide la acción —compartir un PDF en Android e iOS,
 * abrir la impresión del navegador en web— y ningún dato sale del
 * dispositivo. El caso de uso solo genera; este puerto entrega.
 */
export interface ClaimDocumentRenderer {
  /** Muestra el documento (compartir PDF o imprimir según plataforma). */
  render(document: ClaimDocument): Promise<void>;
}
