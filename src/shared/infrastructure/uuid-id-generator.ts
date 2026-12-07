import * as Crypto from 'expo-crypto';
import type { IdGenerator } from '../domain/services/id-generator';

/**
 * `IdGenerator` real (SPEC 12): UUID v4 (RFC 4122) generado por
 * `expo-crypto`, el módulo first-party de Expo para operaciones
 * criptográficas.
 *
 * Sin estado propio: cada llamada consulta de nuevo al módulo, que
 * produce identificadores únicos con valores aleatorios
 * criptográficamente seguros.
 */
export class UuidIdGenerator implements IdGenerator {
  generate(): string {
    return Crypto.randomUUID();
  }
}
