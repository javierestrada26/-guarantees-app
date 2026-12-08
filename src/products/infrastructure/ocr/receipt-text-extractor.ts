import MlkitOcr from 'rn-mlkit-ocr';

import type {
  ReceiptText,
  ReceiptTextExtractor,
} from '@/products/application/ports/receipt-text-extractor';

/**
 * `ReceiptTextExtractor` real en Android e iOS (SPEC 13): ML Kit
 * on-device con el modelo Latin —el único que la build incluye, según
 * la configuración del plugin en `app.json`.
 *
 * Acepta URIs locales (la copia persistente del recibo o la captura
 * temporal) y nunca envía la imagen a un servicio externo: el
 * reconocimiento corre en el dispositivo.
 */
export class MlKitReceiptTextExtractor implements ReceiptTextExtractor {
  async extract(imageUri: string): Promise<ReceiptText> {
    const result = await MlkitOcr.recognizeText(imageUri, 'latin');
    return { text: result.text };
  }
}

/** Fábrica del adaptador nativo; la usa el composition root. */
export function createReceiptTextExtractor(): ReceiptTextExtractor {
  return new MlKitReceiptTextExtractor();
}
