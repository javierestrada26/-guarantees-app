import {
  FakeDatabase,
  FakeSettingsRepository,
} from '../../../helpers/fake-persistence';
import type {
  ReceiptText,
  ReceiptTextExtractor,
} from '../../../../src/products/application/ports/receipt-text-extractor';
import { ReadReceiptUseCase } from '../../../../src/products/application/use-cases/read-receipt.use-case';
import { ReceiptReadingError } from '../../../../src/shared/application/errors/application.errors';
import { DEFAULT_SETTINGS, type Settings } from '../../../../src/settings/domain/entities/settings.entity';

/** Doble del extractor: registra la llamada y devuelve lo decidido por la prueba. */
function createExtractorDouble(): {
  extractor: ReceiptTextExtractor;
  extract: jest.Mock;
} {
  const extract = jest.fn();
  return { extractor: { extract }, extract };
}

function settingsWithCurrency(currency: Settings['currency']): Settings {
  return { ...DEFAULT_SETTINGS, currency };
}

describe('ReadReceiptUseCase', () => {
  test('devuelve los datos parseados y el texto crudo', async () => {
    const { extractor, extract } = createExtractorDouble();
    extract.mockResolvedValue({
      text: ['FALABELLA', '2026-11-18', 'TOTAL 34.990'].join('\n'),
    } satisfies ReceiptText);
    const database = new FakeDatabase();
    const useCase = new ReadReceiptUseCase({
      receiptTextExtractor: extractor,
      settingsRepository: new FakeSettingsRepository(database),
    });

    const result = await useCase.execute('file:///recibos/recibo.jpg');

    expect(extract).toHaveBeenCalledTimes(1);
    expect(extract).toHaveBeenCalledWith('file:///recibos/recibo.jpg');
    expect(result.receiptData.storeName).toBe('FALABELLA');
    expect(result.receiptData.purchaseDate).toBe('2026-11-18');
    expect(result.receiptData.total).toEqual({ amountCents: 3_499_000, currency: 'CLP' });
    expect(result.rawText).toContain('TOTAL 34.990');
  });

  test('un texto vacío devuelve el resultado con todos los campos undefined', async () => {
    const { extractor, extract } = createExtractorDouble();
    extract.mockResolvedValue({ text: '' } satisfies ReceiptText);
    const useCase = new ReadReceiptUseCase({
      receiptTextExtractor: extractor,
      settingsRepository: new FakeSettingsRepository(new FakeDatabase()),
    });

    const result = await useCase.execute('file:///recibos/vacio.jpg');

    expect(result.receiptData).toEqual({});
    expect(result.rawText).toBe('');
  });

  test('una lectura parcial devuelve undefined solo en los campos faltantes', async () => {
    const { extractor, extract } = createExtractorDouble();
    extract.mockResolvedValue({
      text: ['FALABELLA', '18/11/2026', 'Hervidor Oster'].join('\n'),
    } satisfies ReceiptText);
    const useCase = new ReadReceiptUseCase({
      receiptTextExtractor: extractor,
      settingsRepository: new FakeSettingsRepository(new FakeDatabase()),
    });

    const result = await useCase.execute('file:///recibos/parcial.jpg');

    expect(result.receiptData.storeName).toBe('FALABELLA');
    expect(result.receiptData.purchaseDate).toBe('2026-11-18');
    expect(result.receiptData.total).toBeUndefined();
  });

  test('traduce un fallo del extractor a ReceiptReadingError', async () => {
    const { extractor, extract } = createExtractorDouble();
    extract.mockRejectedValue(new Error('motor OCR caído'));
    const useCase = new ReadReceiptUseCase({
      receiptTextExtractor: extractor,
      settingsRepository: new FakeSettingsRepository(new FakeDatabase()),
    });

    await expect(useCase.execute('file:///recibos/roto.jpg')).rejects.toBeInstanceOf(
      ReceiptReadingError,
    );
    await expect(useCase.execute('file:///recibos/roto.jpg')).rejects.toThrow(
      /motor OCR caído/,
    );
  });

  test('usa la moneda de Settings para el Money del total', async () => {
    const { extractor, extract } = createExtractorDouble();
    extract.mockResolvedValue({ text: 'TIENDA TEST\nTOTAL 1.000' } satisfies ReceiptText);
    const database = new FakeDatabase();
    database.setSettings(settingsWithCurrency('MXN'));
    const useCase = new ReadReceiptUseCase({
      receiptTextExtractor: extractor,
      settingsRepository: new FakeSettingsRepository(database),
    });

    const result = await useCase.execute('file:///recibos/mxn.jpg');

    expect(result.receiptData.total).toEqual({ amountCents: 100_000, currency: 'MXN' });
  });

  test('no guarda el archivo ni crea entidades: solo extrae y parsea', async () => {
    const { extractor, extract } = createExtractorDouble();
    extract.mockResolvedValue({ text: 'TOTAL 1.000' } satisfies ReceiptText);
    const database = new FakeDatabase();
    const settingsRepository = new FakeSettingsRepository(database);
    const useCase = new ReadReceiptUseCase({
      receiptTextExtractor: extractor,
      settingsRepository,
    });

    await useCase.execute('file:///recibos/solo-lectura.jpg');

    // Ni colecciones ni ajustes cambian: la lectura no escribe nada.
    expect(database.snapshot().collections.products).toEqual([]);
    expect(database.snapshot().collections.attachments).toEqual([]);
  });
});
