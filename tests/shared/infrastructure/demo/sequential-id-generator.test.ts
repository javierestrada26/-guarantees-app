import { SequentialIdGenerator } from '../../../../src/shared/infrastructure/demo/sequential-id-generator';
import type { IdGenerator } from '../../../../src/shared/domain/services/id-generator';

describe('SequentialIdGenerator', () => {
  test('genera ids secuenciales con el prefijo indicado', () => {
    const generator: IdGenerator = new SequentialIdGenerator('compra');

    expect(generator.generate()).toBe('compra-1');
    expect(generator.generate()).toBe('compra-2');
    expect(generator.generate()).toBe('compra-3');
  });

  test('nunca repite un id', () => {
    const generator = new SequentialIdGenerator();
    const ids = new Set(Array.from({ length: 500 }, () => generator.generate()));

    expect(ids.size).toBe(500);
  });

  test('usa el prefijo "demo" por defecto', () => {
    const generator: IdGenerator = new SequentialIdGenerator();

    expect(generator.generate()).toBe('demo-1');
  });

  test('instancias independientes no colisionan', () => {
    const first = new SequentialIdGenerator();
    const second = new SequentialIdGenerator();

    first.generate();

    expect(second.generate()).toBe('demo-1');
  });
});
