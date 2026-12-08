/**
 * Puerto de aplicación: extractor de texto de recibos (SPEC 13).
 *
 * Cada plataforma tiene su adaptador —ML Kit Latin en Android e iOS,
 * Tesseract.js en web— inyectado desde el composition root. El caso de
 * uso y el parser solo conocen esta interfaz: el motor OCR es un
 * detalle de infraestructura y ninguna imagen sale del dispositivo.
 */
export interface ReceiptText {
  /** Texto crudo reconocido, con líneas separadas por saltos de línea. */
  readonly text: string;
}

export interface ReceiptTextExtractor {
  /** Extrae el texto de la imagen del recibo (URI local). */
  extract(imageUri: string): Promise<ReceiptText>;
}
