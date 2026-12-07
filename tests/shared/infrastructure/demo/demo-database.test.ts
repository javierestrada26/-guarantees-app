import {
  DemoDatabase,
  type DemoSnapshot,
} from '../../../../src/shared/infrastructure/demo/demo-database';

/** Fila de prueba: objeto plano con anidación para verificar la copia profunda. */
interface Row {
  readonly id: string;
  readonly payload: { value: number };
}

function row(id: string, value: number): Row {
  return { id, payload: { value } };
}

describe('DemoDatabase', () => {
  test('collection devuelve siempre la misma instancia: lo que escribe un adaptador lo ve el siguiente', () => {
    const database = new DemoDatabase();

    database.collection<Row>('products').set('product-1', row('product-1', 1));

    expect(database.collection<Row>('products').get('product-1')).toEqual(row('product-1', 1));
    expect(database.collection<Row>('products')).toBe(database.collection<Row>('products'));
  });

  test('snapshot y restore revierten creaciones, actualizaciones y borrados', () => {
    const database = new DemoDatabase();
    database.collection<Row>('products').set('product-1', row('product-1', 1));
    const snapshot: DemoSnapshot = database.snapshot();

    database.collection<Row>('products').set('product-2', row('product-2', 2));
    database.collection<Row>('products').set('product-1', row('product-1', 99));
    database.collection<Row>('stores').set('store-1', row('store-1', 7));
    database.collection<Row>('categories').delete('categories');

    database.restore(snapshot);

    expect(database.collection<Row>('products').get('product-1')).toEqual(row('product-1', 1));
    expect(database.collection<Row>('products').has('product-2')).toBe(false);
    expect(database.collection<Row>('stores').size).toBe(0);
  });

  test('el snapshot es inmune a mutaciones posteriores del estado (copia profunda)', () => {
    const database = new DemoDatabase();
    database.collection<Row>('warranties').set('warranty-1', row('warranty-1', 10));
    const snapshot = database.snapshot();

    // Mutación en sitio de una entidad ya guardada, después del snapshot.
    const saved = database.collection<Row>('warranties').get('warranty-1');
    expect(saved).not.toBeNull();
    (saved as unknown as { payload: { value: number } }).payload.value = 777;
    database.collection<Row>('warranties').delete('warranty-1');

    database.restore(snapshot);

    expect(database.collection<Row>('warranties').get('warranty-1')).toEqual(
      row('warranty-1', 10),
    );
  });

  test('restore repuebla la MISMA instancia del Map: las referencias retenidas siguen siendo válidas', () => {
    const database = new DemoDatabase();
    const products = database.collection<Row>('products');
    products.set('product-1', row('product-1', 1));
    const snapshot = database.snapshot();

    products.set('product-2', row('product-2', 2));
    database.restore(snapshot);

    expect(database.collection<Row>('products')).toBe(products);
    expect(products.has('product-2')).toBe(false);
    expect(products.get('product-1')).toEqual(row('product-1', 1));
  });

  test('getSettings devuelve undefined hasta que se guarda; snapshot/restore cubre la fila de ajustes', () => {
    const database = new DemoDatabase();

    expect(database.getSettings<{ theme: string }>()).toBeUndefined();

    const settings = { theme: 'light', reminderOffsetsDays: [30, 7] };
    database.setSettings(settings);
    const snapshot = database.snapshot();

    database.setSettings({ theme: 'dark', reminderOffsetsDays: [30] });

    expect(database.getSettings<{ theme: string }>()).toEqual({
      theme: 'dark',
      reminderOffsetsDays: [30],
    });

    database.restore(snapshot);

    expect(database.getSettings<{ theme: string; reminderOffsetsDays: number[] }>()).toEqual(
      settings,
    );
  });

  test('restore de un snapshot tomado sin ajustes vuelve a undefined', () => {
    const database = new DemoDatabase();
    database.setSettings({ theme: 'dark' });
    const emptySnapshot = new DemoDatabase().snapshot();

    database.restore(emptySnapshot);

    expect(database.getSettings()).toBeUndefined();
  });

  test('clear vacía todas las colecciones y la fila de ajustes (re-sembreado)', () => {
    const database = new DemoDatabase();
    database.collection<Row>('products').set('product-1', row('product-1', 1));
    database.collection<Row>('claims').set('claim-1', row('claim-1', 2));
    database.setSettings({ theme: 'dark' });

    database.clear();

    expect(database.collection<Row>('products').size).toBe(0);
    expect(database.collection<Row>('claims').size).toBe(0);
    expect(database.getSettings()).toBeUndefined();
    // Las instancias de los Map se conservan: los adaptadores siguen válidos.
    expect(database.collection<Row>('products').has('product-1')).toBe(false);
  });
});
