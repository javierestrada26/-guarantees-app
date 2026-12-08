import { createWorker, OEM } from 'tesseract.js';

import type {
  ReceiptText,
  ReceiptTextExtractor,
} from '@/products/application/ports/receipt-text-extractor';

/** Idioma del modelo: recibos en español (Chile). */
const RECEIPT_LANGUAGE = 'spa';

/**
 * `ReceiptTextExtractor` real en web (SPEC 13): Tesseract.js, la
 * alternativa local equivalente al ML Kit nativo.
 *
 * - La imagen nunca sale del navegador: el motor WASM corre local y
 *   solo el modelo de idioma se descarga (y se cachea) la primera vez.
 * - El worker se termina tras cada lectura: sin estado entre capturas.
 */
export class TesseractReceiptTextExtractor implements ReceiptTextExtractor {
  async extract(imageUri: string): Promise<ReceiptText> {
    const worker = await createWorker(RECEIPT_LANGUAGE, OEM.LSTM_ONLY, {
      logger: () => {},
      // Sin esto, tesseract relanza los fallos del worker dentro de
      // `onmessage` y quedan como errores no capturados; la promesa de
      // `recognize` se rechaza igual y el caso de uso la traduce.
      errorHandler: () => {},
    });
    try {
      const result = await worker.recognize(imageUri);
      return { text: result.data.text };
    } finally {
      await worker.terminate();
    }
  }
}

/** Fábrica del adaptador web; la usa el composition root. */
export function createReceiptTextExtractor(): ReceiptTextExtractor {
  return new TesseractReceiptTextExtractor();
}
