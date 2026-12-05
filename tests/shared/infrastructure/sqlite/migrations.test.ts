import type { SQLiteDatabase } from 'expo-sqlite';
import {
  SYSTEM_CATEGORY_SEEDS,
} from '../../../../src/categories/domain/entities/category.entity';
import {
  DATABASE_VERSION,
  runMigrations,
} from '../../../../src/shared/infrastructure/sqlite/migrations';

/**
 * Doble de `SQLiteDatabase` que graba los eventos en orden:
 * `begin` → sentencias → `commit`. Así se puede comprobar que toda la
 * migración se ejecuta dentro de `withTransactionAsync`.
 */
interface StatementEvent {
  readonly kind: 'statement';
  readonly source: string;
  readonly params?: readonly unknown[];
}

type MigrationEvent =
  | StatementEvent
  | { readonly kind: 'begin' }
  | { readonly kind: 'commit' };

function statementEvents(
  events: readonly MigrationEvent[],
): readonly StatementEvent[] {
  return events.filter(
    (event): event is StatementEvent => event.kind === 'statement',
  );
}

/**
 * Crea un doble de `SQLiteDatabase` cuyo `PRAGMA user_version` devuelve
 * `userVersion` (o ninguna fila si es `null`). `withTransactionAsync`
 * ejecuta la tarea entre marcadores `begin`/`commit` para que el orden
 * quede grabado.
 */
function createDatabaseDouble(userVersion: number | null): {
  db: SQLiteDatabase;
  events: MigrationEvent[];
  getFirstAsync: ReturnType<typeof jest.fn>;
  withTransactionAsync: ReturnType<typeof jest.fn>;
} {
  const events: MigrationEvent[] = [];
  const getFirstAsync = jest
    .fn()
    .mockResolvedValue(
      userVersion === null ? null : { user_version: userVersion },
    );
  const runAsync = jest.fn(
    async (source: string, params?: readonly unknown[]) => {
      events.push({ kind: 'statement', source, params });
    },
  );
  const withTransactionAsync = jest.fn(async (task: () => Promise<void>) => {
    events.push({ kind: 'begin' });
    await task();
    events.push({ kind: 'commit' });
  });
  const db = {
    getFirstAsync,
    runAsync,
    withTransactionAsync,
  } as unknown as SQLiteDatabase;

  return { db, events, getFirstAsync, withTransactionAsync };
}

/** Ejecuta `runMigrations` sobre una base recién creada (versión 0). */
async function runOnFreshDatabase(): Promise<readonly MigrationEvent[]> {
  const { db, events } = createDatabaseDouble(0);
  await runMigrations(db);
  return events;
}

describe('DATABASE_VERSION', () => {
  test('es 1 (versión congelada al terminar esta spec)', () => {
    expect(DATABASE_VERSION).toBe(1);
  });
});

describe('runMigrations', () => {
  test('lee la versión actual con PRAGMA user_version antes de migrar', async () => {
    const { db, getFirstAsync, withTransactionAsync } = createDatabaseDouble(0);

    await runMigrations(db);

    expect(getFirstAsync).toHaveBeenCalledTimes(1);
    expect(getFirstAsync).toHaveBeenCalledWith('PRAGMA user_version');
    expect(
      getFirstAsync.mock.invocationCallOrder[0],
    ).toBeLessThan(withTransactionAsync.mock.invocationCallOrder[0]);
  });

  test.each([DATABASE_VERSION, DATABASE_VERSION + 1])(
    'no ejecuta ninguna sentencia cuando user_version = %p',
    async (version) => {
      const { db, events, withTransactionAsync } = createDatabaseDouble(version);

      await runMigrations(db);

      expect(events).toHaveLength(0);
      expect(withTransactionAsync).not.toHaveBeenCalled();
    },
  );

  test('trata una respuesta sin filas como versión 0 y migra', async () => {
    const { db, events, withTransactionAsync } = createDatabaseDouble(null);

    await runMigrations(db);

    expect(withTransactionAsync).toHaveBeenCalledTimes(1);
    expect(statementEvents(events).length).toBeGreaterThan(0);
  });

  describe('migración inicial (user_version = 0)', () => {
    test('ejecuta toda la migración dentro de withTransactionAsync', async () => {
      const events = await runOnFreshDatabase();

      expect(events[0]).toEqual({ kind: 'begin' });
      expect(events[events.length - 1]).toEqual({ kind: 'commit' });
      expect(statementEvents(events).length).toBe(events.length - 2);
    });

    test('crea exactamente las tablas categories, stores y products', async () => {
      const createTableEvents = statementEvents(
        await runOnFreshDatabase(),
      ).filter((event) => event.source.includes('CREATE TABLE'));

      const tableNames = createTableEvents.map(
        (event) => /CREATE TABLE (\w+)/.exec(event.source)?.[1],
      );

      expect(createTableEvents).toHaveLength(3);
      expect(tableNames).toEqual(['categories', 'stores', 'products']);
    });

    test('products declara claves foráneas ON DELETE RESTRICT y la paridad del precio', async () => {
      const productsTable = statementEvents(await runOnFreshDatabase())
        .map((event) => event.source)
        .find((source) => source.includes('CREATE TABLE products'));

      expect(productsTable).toContain(
        'FOREIGN KEY (category_id) REFERENCES categories(id)',
      );
      expect(productsTable).toContain(
        'FOREIGN KEY (store_id) REFERENCES stores(id)',
      );
      expect((productsTable?.match(/ON DELETE RESTRICT/g) ?? []).length).toBe(2);
      expect(productsTable).toContain('purchase_price_amount_cents IS NULL');
      expect(productsTable).toContain('purchase_price_currency IS NOT NULL');
    });

    test('crea los índices por categoría y por tienda', async () => {
      const indexNames = statementEvents(await runOnFreshDatabase())
        .filter((event) => event.source.includes('CREATE INDEX'))
        .map((event) => /CREATE INDEX (\w+)/.exec(event.source)?.[1]);

      expect(indexNames).toEqual([
        'products_category_id_idx',
        'products_store_id_idx',
      ]);
    });

    test('crea los triggers que protegen las categorías del sistema', async () => {
      const triggerSources = statementEvents(await runOnFreshDatabase())
        .filter((event) => event.source.includes('CREATE TRIGGER'))
        .map((event) => event.source);

      const triggerNames = triggerSources.map(
        (source) => /CREATE TRIGGER (\w+)/.exec(source)?.[1],
      );
      expect(triggerNames).toEqual([
        'categories_system_update_guard',
        'categories_system_delete_guard',
      ]);

      const updateGuard = triggerSources.find((source) =>
        source.includes('categories_system_update_guard'),
      );
      expect(updateGuard).toContain('BEFORE UPDATE ON categories');
      expect(updateGuard).toContain('WHEN OLD.is_system = 1');
      expect(updateGuard).toContain('RAISE(ABORT');

      const deleteGuard = triggerSources.find((source) =>
        source.includes('categories_system_delete_guard'),
      );
      expect(deleteGuard).toContain('BEFORE DELETE ON categories');
      expect(deleteGuard).toContain('WHEN OLD.is_system = 1');
      expect(deleteGuard).toContain('RAISE(ABORT');
    });

    test('siembra las cuatro semillas con INSERT OR IGNORE y parámetros', async () => {
      const seedEvents = statementEvents(await runOnFreshDatabase()).filter(
        (event) => event.source.includes('INSERT OR IGNORE INTO categories'),
      );

      expect(seedEvents).toHaveLength(SYSTEM_CATEGORY_SEEDS.length);
      SYSTEM_CATEGORY_SEEDS.forEach((seed, index) => {
        expect(seedEvents[index]?.params).toEqual([
          seed.id,
          seed.name,
          seed.icon,
          seed.color,
          seed.defaultWarrantyMonths,
          1,
          seed.createdAt,
        ]);
      });
    });

    test('termina actualizando PRAGMA user_version a 1', async () => {
      const statements = statementEvents(await runOnFreshDatabase());

      expect(statements[statements.length - 1]?.source).toBe(
        'PRAGMA user_version = 1',
      );
    });
  });
});
