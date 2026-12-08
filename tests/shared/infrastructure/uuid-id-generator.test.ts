import * as Crypto from 'expo-crypto';
import { UuidIdGenerator } from '../../../src/shared/infrastructure/uuid-id-generator';
import type { IdGenerator } from '../../../src/shared/domain/services/id-generator';

/**
 * Doble de `expo-crypto`: en Jest el módulo nativo no está disponible
 * (jest-expo lo auto-mockea como `jest.fn(async () => {})`), así que se
 * sustituye por un espía controlado. La unicidad real del UUIDv4 la
 * garantiza expo-crypto en el dispositivo; la suite verifica la
 * delegación y la ausencia de estado en el adaptador.
 */
jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(),
}));

describe('UuidIdGenerator', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  test('delega en expo-crypto: devuelve exactamente el UUID que produce randomUUID', () => {
    (Crypto.randomUUID as jest.Mock).mockReturnValue('uuid-desde-expo-crypto');
    const generator: IdGenerator = new UuidIdGenerator();

    expect(generator.generate()).toBe('uuid-desde-expo-crypto');
    expect(Crypto.randomUUID).toHaveBeenCalledTimes(1);
  });

  test('no repite ni cachea: cada llamada consulta de nuevo al módulo', () => {
    (Crypto.randomUUID as jest.Mock)
      .mockReturnValueOnce('uuid-1')
      .mockReturnValueOnce('uuid-2');
    const generator: IdGenerator = new UuidIdGenerator();

    const ids = [generator.generate(), generator.generate()];

    expect(ids).toEqual(['uuid-1', 'uuid-2']);
    expect(new Set(ids).size).toBe(2);
    expect(Crypto.randomUUID).toHaveBeenCalledTimes(2);
  });

  test('instancias independientes comparten la misma fuente sin estado propio', () => {
    (Crypto.randomUUID as jest.Mock)
      .mockReturnValueOnce('uuid-a')
      .mockReturnValueOnce('uuid-b');
    const first: IdGenerator = new UuidIdGenerator();
    const second: IdGenerator = new UuidIdGenerator();

    expect(first.generate()).toBe('uuid-a');
    expect(second.generate()).toBe('uuid-b');
  });
});
