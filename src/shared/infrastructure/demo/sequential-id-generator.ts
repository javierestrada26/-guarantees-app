import type { IdGenerator } from '../../domain/services/id-generator';

/**
 * `IdGenerator` determinista para la demo (SPEC 11): ids secuenciales
 * predecibles (`demo-1`, `demo-2`, ...) en lugar de UUIDs, para que las
 * pruebas y las capturas visuales sean estables.
 */
export class SequentialIdGenerator implements IdGenerator {
  private readonly prefix: string;
  private next: number;

  constructor(prefix = 'demo') {
    this.prefix = prefix;
    this.next = 1;
  }

  generate(): string {
    const id = `${this.prefix}-${this.next}`;
    this.next += 1;
    return id;
  }
}
