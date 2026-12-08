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
 * `begin` → sentencias → `commit`. Así se puede comprobar que cada
 * versión de la migración se ejecuta dentro de su propia
 * `withTransactionAsync`.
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
 * Sentencias de la enésima transacción (indexada desde 0) entre los
 * eventos grabados: las que quedan entre el marcador `begin` número
 * `index` y su `commit` correspondiente. Devuelve `[]` si no existe.
 */
function transactionStatements(
  events: readonly MigrationEvent[],
  index: number,
): readonly StatementEvent[] {
  const beginPositions: number[] = [];
  events.forEach((event, position) => {
    if (event.kind === 'begin') {
      beginPositions.push(position);
    }
  });

  const begin = beginPositions[index];
  if (begin === undefined) {
    return [];
  }

  const statements: StatementEvent[] = [];
  for (let position = begin + 1; position < events.length; position += 1) {
    const event = events[position];
    if (event.kind === 'commit') {
      break;
    }
    if (event.kind === 'statement') {
      statements.push(event);
    }
  }
  return statements;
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
  getFirstAsync: jest.Mock;
  withTransactionAsync: jest.Mock;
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

/**
 * Ejecuta `runMigrations` sobre una base ya migrada a la versión 1
 * (punto de partida tras publicar SPEC 04).
 */
async function runOnVersionOneDatabase(): Promise<readonly MigrationEvent[]> {
  const { db, events } = createDatabaseDouble(1);
  await runMigrations(db);
  return events;
}

/**
 * Ejecuta `runMigrations` sobre una base ya migrada a la versión 2
 * (punto de partida tras publicar SPEC 05).
 */
async function runOnVersionTwoDatabase(): Promise<readonly MigrationEvent[]> {
  const { db, events } = createDatabaseDouble(2);
  await runMigrations(db);
  return events;
}

/** Sentencias de V1 (transacción 0) sobre una base nueva. */
async function v1Statements(): Promise<readonly StatementEvent[]> {
  return transactionStatements(await runOnFreshDatabase(), 0);
}

/** Sentencias de V2 puras, sobre una base con `user_version = 1`. */
async function v2Statements(): Promise<readonly StatementEvent[]> {
  return transactionStatements(await runOnVersionOneDatabase(), 0);
}

/**
 * Sentencias de V3 puras, sobre una base con `user_version = 2`: la
 * primera transacción (V4 queda en la segunda).
 */
async function v3Statements(): Promise<readonly StatementEvent[]> {
  return transactionStatements(await runOnVersionTwoDatabase(), 0);
}

/**
 * Ejecuta `runMigrations` sobre una base ya migrada a la versión 3
 * (punto de partida tras publicar SPEC 09).
 */
async function runOnVersionThreeDatabase(): Promise<readonly MigrationEvent[]> {
  const { db, events } = createDatabaseDouble(3);
  await runMigrations(db);
  return events;
}

/** Sentencias de V4 puras, sobre una base con `user_version = 3`. */
async function v4Statements(): Promise<readonly StatementEvent[]> {
  return statementEvents(await runOnVersionThreeDatabase());
}

describe('DATABASE_VERSION', () => {
  test('es 4 (versión congelada al terminar esta spec)', () => {
    expect(DATABASE_VERSION).toBe(4);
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

    expect(withTransactionAsync).toHaveBeenCalledTimes(4);
    expect(statementEvents(events).length).toBeGreaterThan(0);
  });

  describe('base nueva (user_version = 0)', () => {
    test('ejecuta V1, V2, V3 y V4, cada una en su propia transacción', async () => {
      const events = await runOnFreshDatabase();

      const kinds = events.map((event) => event.kind);
      expect(kinds[0]).toBe('begin');
      expect(kinds[kinds.length - 1]).toBe('commit');
      expect(kinds.filter((kind) => kind !== 'statement')).toEqual([
        'begin',
        'commit',
        'begin',
        'commit',
        'begin',
        'commit',
        'begin',
        'commit',
      ]);
    });

    test('V1 termina fijando PRAGMA user_version = 1 de forma explícita', async () => {
      const v1 = await v1Statements();

      expect(v1[v1.length - 1]?.source).toBe('PRAGMA user_version = 1');
    });

    test('V2 se ejecuta como segunda transacción y termina en PRAGMA user_version = 2', async () => {
      const v2 = transactionStatements(await runOnFreshDatabase(), 1);

      expect(v2.length).toBeGreaterThan(0);
      expect(v2[v2.length - 1]?.source).toBe('PRAGMA user_version = 2');
    });

    test('V3 se ejecuta como tercera transacción y termina en PRAGMA user_version = 3', async () => {
      const v3 = transactionStatements(await runOnFreshDatabase(), 2);

      expect(v3.length).toBeGreaterThan(0);
      expect(v3[v3.length - 1]?.source).toBe('PRAGMA user_version = 3');
    });

    test('V4 se ejecuta como cuarta transacción y termina en PRAGMA user_version = 4', async () => {
      const v4 = transactionStatements(await runOnFreshDatabase(), 3);

      expect(v4.length).toBeGreaterThan(0);
      expect(v4[v4.length - 1]?.source).toBe('PRAGMA user_version = 4');
    });

    test('crea exactamente las tablas categories, stores y products en V1', async () => {
      const createTableEvents = (await v1Statements()).filter((event) =>
        event.source.includes('CREATE TABLE'),
      );

      const tableNames = createTableEvents.map(
        (event) => /CREATE TABLE (\w+)/.exec(event.source)?.[1],
      );

      expect(createTableEvents).toHaveLength(3);
      expect(tableNames).toEqual(['categories', 'stores', 'products']);
    });

    test('products declara claves foráneas ON DELETE RESTRICT y la paridad del precio', async () => {
      const productsTable = (await v1Statements())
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

    test('crea los índices por categoría y por tienda en V1', async () => {
      const indexNames = (await v1Statements())
        .filter((event) => event.source.includes('CREATE INDEX'))
        .map((event) => /CREATE INDEX (\w+)/.exec(event.source)?.[1]);

      expect(indexNames).toEqual([
        'products_category_id_idx',
        'products_store_id_idx',
      ]);
    });

    test('crea los triggers que protegen las categorías del sistema en V1', async () => {
      const triggerSources = (await v1Statements())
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

    test('siembra las cuatro semillas con INSERT OR IGNORE y parámetros en V1', async () => {
      const seedEvents = (await v1Statements()).filter(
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
  });

  describe('base con user_version = 1', () => {
    test('ejecuta V2, V3 y V4, cada una en su propia transacción', async () => {
      const { db, events, withTransactionAsync } = createDatabaseDouble(1);

      await runMigrations(db);

      expect(withTransactionAsync).toHaveBeenCalledTimes(3);
      expect(events[0]).toEqual({ kind: 'begin' });
      expect(events[events.length - 1]).toEqual({ kind: 'commit' });
      expect(
        events
          .filter((event) => event.kind !== 'statement')
          .map((event) => event.kind),
      ).toEqual([
        'begin',
        'commit',
        'begin',
        'commit',
        'begin',
        'commit',
      ]);
      expect(transactionStatements(events, 0).at(-1)?.source).toBe(
        'PRAGMA user_version = 2',
      );
      expect(transactionStatements(events, 1).at(-1)?.source).toBe(
        'PRAGMA user_version = 3',
      );
      expect(transactionStatements(events, 2).at(-1)?.source).toBe(
        'PRAGMA user_version = 4',
      );
    });

    test('ejecuta exactamente las siete sentencias de V2', async () => {
      const statements = await v2Statements();

      // 3 tablas + 3 índices + PRAGMA user_version = 2.
      expect(statements).toHaveLength(7);
    });

    test('no re-ejecuta ninguna sentencia de V1', async () => {
      const sources = (await v2Statements()).map((event) => event.source);

      expect(
        sources.some((source) => source.includes('CREATE TABLE categories')),
      ).toBe(false);
      expect(
        sources.some((source) => source.includes('CREATE TABLE stores')),
      ).toBe(false);
      expect(
        sources.some((source) => source.includes('CREATE TABLE products')),
      ).toBe(false);
      expect(
        sources.some((source) => source.includes('CREATE TRIGGER')),
      ).toBe(false);
      expect(
        sources.some((source) => source.includes('INSERT OR IGNORE')),
      ).toBe(false);
      expect(
        sources.some((source) => source.includes('PRAGMA user_version = 1')),
      ).toBe(false);
    });

    test('termina actualizando PRAGMA user_version = 2', async () => {
      const statements = await v2Statements();

      expect(statements[statements.length - 1]?.source).toBe(
        'PRAGMA user_version = 2',
      );
    });
  });

  describe('base con user_version = 2', () => {
    test('ejecuta V3 y V4, cada una en su propia transacción', async () => {
      const { db, events, withTransactionAsync } = createDatabaseDouble(2);

      await runMigrations(db);

      expect(withTransactionAsync).toHaveBeenCalledTimes(2);
      expect(events[0]).toEqual({ kind: 'begin' });
      expect(events[events.length - 1]).toEqual({ kind: 'commit' });
    });

    test('ejecuta exactamente las cuatro sentencias de V3', async () => {
      const statements = await v3Statements();

      // 2 tablas + 1 índice + PRAGMA user_version = 3.
      expect(statements).toHaveLength(4);
    });

    test('no re-ejecuta ninguna sentencia de V1 ni V2', async () => {
      const sources = (await v3Statements()).map((event) => event.source);

      expect(
        sources.some((source) =>
          /CREATE TABLE (categories|stores|products|warranties|reminders|claims)/.test(
            source,
          ),
        ),
      ).toBe(false);
      expect(sources.some((source) => source.includes('CREATE TRIGGER'))).toBe(
        false,
      );
      expect(sources.some((source) => source.includes('INSERT'))).toBe(false);
      expect(sources).not.toContain('PRAGMA user_version = 1');
      expect(sources).not.toContain('PRAGMA user_version = 2');
    });

    test('termina actualizando PRAGMA user_version = 3', async () => {
      const statements = await v3Statements();

      expect(statements[statements.length - 1]?.source).toBe(
        'PRAGMA user_version = 3',
      );
    });
  });

  describe('base con user_version = 3', () => {
    test('ejecuta solamente V4 dentro de una única transacción', async () => {
      const { db, events, withTransactionAsync } = createDatabaseDouble(3);

      await runMigrations(db);

      expect(withTransactionAsync).toHaveBeenCalledTimes(1);
      expect(events[0]).toEqual({ kind: 'begin' });
      expect(events[events.length - 1]).toEqual({ kind: 'commit' });
    });

    test('ejecuta exactamente las diez sentencias de V4', async () => {
      const statements = await v4Statements();

      // 2 DROP TRIGGER + 2 UPDATE + 2 INSERT + 2 CREATE TRIGGER
      // + 1 ALTER TABLE + PRAGMA user_version = 4.
      expect(statements).toHaveLength(10);
    });

    test('no re-ejecuta ninguna sentencia de V1, V2 ni V3', async () => {
      const sources = (await v4Statements()).map((event) => event.source);

      expect(
        sources.some((source) => /CREATE TABLE/.test(source)),
      ).toBe(false);
      expect(
        sources.some((source) => /CREATE INDEX/.test(source)),
      ).toBe(false);
      expect(sources).not.toContain('PRAGMA user_version = 1');
      expect(sources).not.toContain('PRAGMA user_version = 2');
      expect(sources).not.toContain('PRAGMA user_version = 3');
    });

    test('termina actualizando PRAGMA user_version = 4', async () => {
      const statements = await v4Statements();

      expect(statements[statements.length - 1]?.source).toBe(
        'PRAGMA user_version = 4',
      );
    });
  });

  describe('migración V4 (contenido)', () => {
    test('renombra Electrónica a Tecnología y Vehículos a Herramientas conservando los ids', async () => {
      const updates = (await v4Statements()).filter((event) =>
        event.source.includes('UPDATE categories'),
      );

      expect(updates).toHaveLength(2);
      expect(updates[0]?.params).toEqual([
        'Tecnología',
        'category-system-electronica',
      ]);
      expect(updates[1]?.params).toEqual([
        'Herramientas',
        'category-system-vehiculos',
      ]);
      updates.forEach((event) => {
        // Solo cambia name: icono, color y garantía por defecto se conservan.
        expect(event.source).toContain('SET name = ?');
        expect(event.source).not.toContain('icon');
        expect(event.source).not.toContain('color');
        expect(event.source).not.toContain('default_warranty_months');
      });
    });

    test('inserta Deportes y Otros con sus metadatos del prototipo', async () => {
      const inserts = (await v4Statements()).filter((event) =>
        event.source.includes('INSERT OR IGNORE INTO categories'),
      );

      expect(inserts).toHaveLength(2);
      expect(inserts[0]?.params).toEqual([
        'category-system-deportes',
        'Deportes',
        'figure.outdoor.cycle',
        '#FF2D55',
        12,
        1,
        '2026-01-01',
      ]);
      expect(inserts[1]?.params).toEqual([
        'category-system-otros',
        'Otros',
        'shippingbox',
        '#AF52DE',
        12,
        1,
        '2026-01-01',
      ]);
    });

    test('deja exactamente las seis categorías del prototipo', async () => {
      const v4 = await v4Statements();
      const renames = v4.filter((event) =>
        event.source.includes('UPDATE categories'),
      );
      const inserts = v4.filter((event) =>
        event.source.includes('INSERT OR IGNORE INTO categories'),
      );

      // Ninguna categoría se borra: las seis provienen de las cuatro
      // semillas de V1 (dos renombradas) más las dos semillas de V4.
      const renamedTo = renames.map((event) => event.params?.[0] as string);
      const insertedNames = inserts.map(
        (event) => event.params?.[1] as string,
      );
      const untouchedNames = SYSTEM_CATEGORY_SEEDS.filter(
        (seed) => !renames.some((event) => event.params?.[1] === seed.id),
      ).map((seed) => seed.name);

      expect([...untouchedNames, ...renamedTo, ...insertedNames].sort()).toEqual(
        [
          'Deportes',
          'Electrodomésticos',
          'Herramientas',
          'Hogar',
          'Otros',
          'Tecnología',
        ].sort(),
      );
    });

    test('gestiona los triggers del sistema sin desactivarlos permanentemente', async () => {
      const statements = await v4Statements();

      const kinds = statements.map((event) => {
        const source = event.source;
        if (source.includes('DROP TRIGGER IF EXISTS categories_system_update_guard')) {
          return 'drop-update-guard';
        }
        if (source.includes('DROP TRIGGER IF EXISTS categories_system_delete_guard')) {
          return 'drop-delete-guard';
        }
        if (source.includes('UPDATE categories')) {
          return 'rename';
        }
        if (source.includes('INSERT OR IGNORE INTO categories')) {
          return 'seed';
        }
        if (source.includes('CREATE TRIGGER categories_system_update_guard')) {
          return 'create-update-guard';
        }
        if (source.includes('CREATE TRIGGER categories_system_delete_guard')) {
          return 'create-delete-guard';
        }
        if (source.includes('ALTER TABLE settings')) {
          return 'alter-settings';
        }
        if (source.includes('PRAGMA user_version = 4')) {
          return 'pragma';
        }
        return 'other';
      });

      // Los triggers se retiran antes de tocar categorías y se recrean
      // antes del ALTER y del PRAGMA: nunca quedan desactivados.
      expect(kinds).toEqual([
        'drop-update-guard',
        'drop-delete-guard',
        'rename',
        'rename',
        'seed',
        'seed',
        'create-update-guard',
        'create-delete-guard',
        'alter-settings',
        'pragma',
      ]);
    });

    test('recrea exactamente los mismos triggers que V1', async () => {
      const v1Triggers = (await v1Statements())
        .filter((event) => event.source.includes('CREATE TRIGGER'))
        .map((event) => event.source);
      const v4Triggers = (await v4Statements())
        .filter((event) => event.source.includes('CREATE TRIGGER'))
        .map((event) => event.source);

      expect(v4Triggers).toEqual(v1Triggers);
    });

    test('conserva los ajustes existentes: solo añade la columna nueva con valor 12', async () => {
      const settingsStatements = (await v4Statements()).filter((event) =>
        event.source.includes('settings'),
      );

      expect(settingsStatements).toHaveLength(1);
      expect(settingsStatements[0]?.source).toContain('ALTER TABLE settings');
      expect(settingsStatements[0]?.source).toContain(
        'ADD COLUMN default_warranty_months INTEGER NOT NULL',
      );
      expect(settingsStatements[0]?.source).toContain('DEFAULT 12');
      expect(settingsStatements[0]?.source).toContain(
        'CHECK (default_warranty_months BETWEEN 1 AND 240)',
      );
      // Sin parámetros: la sentencia no reescribe ninguna fila existente.
      expect(settingsStatements[0]?.params).toBeUndefined();
    });

    test('ningún producto pierde su category_id', async () => {
      const sources = (await v4Statements()).map((event) => event.source);

      expect(sources.some((source) => source.includes('products'))).toBe(
        false,
      );
      expect(sources.some((source) => /^\s*DELETE/i.test(source))).toBe(
        false,
      );
    });
  });

  describe('migración V2 (objetos nuevos)', () => {
    test('crea exactamente las tablas warranties, reminders y claims', async () => {
      const createTableEvents = (await v2Statements()).filter((event) =>
        event.source.includes('CREATE TABLE'),
      );

      const tableNames = createTableEvents.map(
        (event) => /CREATE TABLE (\w+)/.exec(event.source)?.[1],
      );

      expect(createTableEvents).toHaveLength(3);
      expect(tableNames).toEqual(['warranties', 'reminders', 'claims']);
    });

    test('crea los índices por producto y por garantía', async () => {
      const indexNames = (await v2Statements())
        .filter((event) => event.source.includes('CREATE INDEX'))
        .map((event) => /CREATE INDEX (\w+)/.exec(event.source)?.[1]);

      expect(indexNames).toEqual([
        'warranties_product_id_idx',
        'reminders_warranty_id_idx',
        'claims_warranty_id_idx',
      ]);
    });

    test('warranties declara la clave foránea restrictiva y sus checks', async () => {
      const warrantiesTable = (await v2Statements())
        .map((event) => event.source)
        .find((source) => source.includes('CREATE TABLE warranties'));

      expect(warrantiesTable).toContain(
        'FOREIGN KEY (product_id) REFERENCES products(id)',
      );
      expect(warrantiesTable).toContain('ON DELETE RESTRICT');
      expect(warrantiesTable).toContain(
        "CHECK (type IN ('manufacturer', 'store', 'extended'))",
      );
      expect(warrantiesTable).toContain(
        'CHECK (duration_months BETWEEN 1 AND 240)',
      );
      expect(warrantiesTable).toContain('CHECK (is_archived IN (0, 1))');
    });

    test('warranties persiste end_date como columna derivada y no tiene columna de estado', async () => {
      const warrantiesTable = (await v2Statements())
        .map((event) => event.source)
        .find((source) => source.includes('CREATE TABLE warranties'));

      expect(warrantiesTable).toContain('end_date TEXT NOT NULL');
      // WarrantyStatus nunca se persiste: se calcula con getWarrantyStatus.
      expect(warrantiesTable).not.toContain('status');
    });

    test('reminders declara la clave foránea restrictiva y sus checks', async () => {
      const remindersTable = (await v2Statements())
        .map((event) => event.source)
        .find((source) => source.includes('CREATE TABLE reminders'));

      expect(remindersTable).toContain(
        'FOREIGN KEY (warranty_id) REFERENCES warranties(id)',
      );
      expect(remindersTable).toContain('ON DELETE RESTRICT');
      expect(remindersTable).toContain('CHECK (offset_days > 0)');
      expect(remindersTable).toContain(
        "CHECK (status IN ('scheduled', 'sent', 'cancelled'))",
      );
    });

    test('reminders persiste fire_at como columna derivada y notification_id opcional', async () => {
      const remindersTable = (await v2Statements())
        .map((event) => event.source)
        .find((source) => source.includes('CREATE TABLE reminders'));

      expect(remindersTable).toContain('fire_at TEXT NOT NULL');
      expect(remindersTable).toContain('notification_id TEXT');
    });

    test('claims declara la clave foránea restrictiva y el check de status', async () => {
      const claimsTable = (await v2Statements())
        .map((event) => event.source)
        .find((source) => source.includes('CREATE TABLE claims'));

      expect(claimsTable).toContain(
        'FOREIGN KEY (warranty_id) REFERENCES warranties(id)',
      );
      expect(claimsTable).toContain('ON DELETE RESTRICT');
      expect(claimsTable).toContain(
        "CHECK (status IN ('open', 'in_progress', 'resolved', 'rejected'))",
      );
    });

    test('claims exige resolved_at en los estados finales y lo prohíbe en los abiertos', async () => {
      const claimsTable = (await v2Statements())
        .map((event) => event.source)
        .find((source) => source.includes('CREATE TABLE claims'));

      expect(claimsTable).toContain(
        "(status IN ('resolved', 'rejected') AND resolved_at IS NOT NULL)",
      );
      expect(claimsTable).toContain(
        "(status IN ('open', 'in_progress')",
      );
      expect(claimsTable).toContain('AND resolved_at IS NULL');
      expect(claimsTable).toContain('AND resolution IS NULL');
    });
  });

  describe('migración V3 (objetos nuevos)', () => {
    test('crea exactamente las tablas attachments y settings', async () => {
      const createTableEvents = (await v3Statements()).filter((event) =>
        event.source.includes('CREATE TABLE'),
      );

      const tableNames = createTableEvents.map(
        (event) => /CREATE TABLE (\w+)/.exec(event.source)?.[1],
      );

      expect(createTableEvents).toHaveLength(2);
      expect(tableNames).toEqual(['attachments', 'settings']);
    });

    test('crea el índice compuesto de adjuntos por tipo e identificador de dueño', async () => {
      const indexStatements = (await v3Statements())
        .map((event) => event.source)
        .filter((source) => source.includes('CREATE INDEX'));

      expect(indexStatements).toHaveLength(1);
      expect(indexStatements[0]).toContain(
        'CREATE INDEX attachments_owner_type_owner_id_idx',
      );
      expect(indexStatements[0]).toContain(
        'ON attachments(owner_type, owner_id)',
      );
    });

    test('attachments persiste la asociación polimórfica sin claves foráneas ni triggers', async () => {
      const statements = await v3Statements();
      const attachmentsTable = statements
        .map((event) => event.source)
        .find((source) => source.includes('CREATE TABLE attachments'));

      expect(attachmentsTable).toContain('owner_type TEXT NOT NULL');
      expect(attachmentsTable).toContain('owner_id TEXT NOT NULL');
      expect(attachmentsTable).not.toContain('product_id');
      expect(attachmentsTable).not.toContain('warranty_id');
      expect(attachmentsTable).not.toContain('claim_id');
      expect(attachmentsTable).not.toContain('FOREIGN KEY');
      expect(
        statements.some((event) => event.source.includes('CREATE TRIGGER')),
      ).toBe(false);
    });

    test('attachments declara los checks de dueño, tipo y tamaño', async () => {
      const attachmentsTable = (await v3Statements())
        .map((event) => event.source)
        .find((source) => source.includes('CREATE TABLE attachments'));

      expect(attachmentsTable).toContain(
        "CHECK (owner_type IN ('product', 'warranty', 'claim'))",
      );
      expect(attachmentsTable).toContain(
        'CHECK (length(trim(owner_id)) > 0)',
      );
      expect(attachmentsTable).toContain("'receipt', 'invoice', 'warranty_card'");
      expect(attachmentsTable).toContain("'manual', 'photo', 'other'");
      expect(attachmentsTable).toContain(
        'CHECK (size_bytes BETWEEN 1 AND 10485760)',
      );
    });

    test('attachments admite PDF e imágenes con subtipo no vacío', async () => {
      const attachmentsTable = (await v3Statements())
        .map((event) => event.source)
        .find((source) => source.includes('CREATE TABLE attachments'));

      expect(attachmentsTable).toContain("mime_type = 'application/pdf'");
      expect(attachmentsTable).toContain("mime_type GLOB 'image/?*'");
    });

    test('settings solamente admite la fila singleton y restringe sus valores', async () => {
      const settingsTable = (await v3Statements())
        .map((event) => event.source)
        .find((source) => source.includes('CREATE TABLE settings'));

      expect(settingsTable).toContain('CHECK (id = 1)');
      expect(settingsTable).toContain(
        "CHECK (currency IN ('MXN', 'USD', 'EUR', 'COP', 'ARS', 'CLP', 'PEN'))",
      );
      expect(settingsTable).toContain(
        'CHECK (notifications_enabled IN (0, 1))',
      );
      expect(settingsTable).toContain(
        "CHECK (theme IN ('system', 'light', 'dark'))",
      );
      expect(settingsTable).toContain(
        'CHECK (expiring_threshold_days >= 0)',
      );
    });

    test('settings exige offsets con JSON válido y raíz de tipo array', async () => {
      const settingsTable = (await v3Statements())
        .map((event) => event.source)
        .find((source) => source.includes('CREATE TABLE settings'));

      expect(settingsTable).toContain('json_valid(reminder_offsets_days)');
      expect(settingsTable).toContain(
        "json_type(reminder_offsets_days) = 'array'",
      );
    });

    test('no inserta DEFAULT_SETTINGS ni ninguna otra fila durante V3', async () => {
      const statements = await v3Statements();

      expect(
        statements.some((event) => /^\s*INSERT/i.test(event.source)),
      ).toBe(false);
    });
  });
});
