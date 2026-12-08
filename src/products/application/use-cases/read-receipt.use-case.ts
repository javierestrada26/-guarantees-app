import type { SettingsRepository } from '@/settings/domain/repositories/settings.repository';
import { ReceiptReadingError } from '@/shared/application/errors/application.errors';
import type { ReceiptTextExtractor } from '../ports/receipt-text-extractor';
import { parseReceiptText, type ReceiptData } from '../services/receipt-parser';

/**
 * Resultado de la lectura de un recibo (SPEC 13). Siempre se devuelve,
 * aunque todos los campos sean `undefined`: la lectura parcial nunca
 * bloquea el ingreso manual.
 */
export interface ReadReceiptResult {
  readonly receiptData: ReceiptData;
  readonly rawText: string;
}

/** Dependencias de `ReadReceiptUseCase`. */
export interface ReadReceiptUseCaseDependencies {
  /** Adaptador de plataforma: ML Kit en nativo, Tesseract.js en web. */
  readonly receiptTextExtractor: ReceiptTextExtractor;
  /** La moneda de `Settings` fija la del `Money` del total. */
  readonly settingsRepository: SettingsRepository;
}

/**
 * Lee un recibo (SPEC 13): extrae el texto con el puerto, lo parsea con
 * el parser puro y devuelve ambos.
 *
 * Reglas:
 * - No guarda el archivo ni crea entidades: solo lee y reporta.
 * - Un fallo del extractor se traduce a `ReceiptReadingError`; el error
 *   técnico del adaptador no cruza a la UI sin envolver.
 * - El parser nunca lanza por datos incompletos.
 */
export class ReadReceiptUseCase {
  private readonly receiptTextExtractor: ReceiptTextExtractor;
  private readonly settingsRepository: SettingsRepository;

  constructor({ receiptTextExtractor, settingsRepository }: ReadReceiptUseCaseDependencies) {
    this.receiptTextExtractor = receiptTextExtractor;
    this.settingsRepository = settingsRepository;
  }

  async execute(imageUri: string): Promise<ReadReceiptResult> {
    const settings = await this.settingsRepository.get();

    let rawText: string;
    try {
      const receiptText = await this.receiptTextExtractor.extract(imageUri);
      rawText = receiptText.text;
    } catch (error) {
      throw new ReceiptReadingError(
        `No se pudo leer el texto del recibo: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    const receiptData = parseReceiptText(rawText, settings.currency);
    return { receiptData, rawText };
  }
}
