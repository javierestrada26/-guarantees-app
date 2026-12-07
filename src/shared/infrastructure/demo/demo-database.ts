/**
 * Estado en memoria que respalda los adaptadores demo (SPEC 11).
 *
 * No conoce ninguna entidad: cada adaptador de repositorio acota el tipo de
 * su colección con `collection<T>(nombre)`, igual que el módulo SQLite es
 * agnóstico y los repositorios concretos hacen el mapeo.
 *
 * La atomicidad de `InMemoryTransactionManager` se apoya en
 * `snapshot()`/`restore()`: copias profundas del estado completo (las
 * entidades son objetos planos serializables, sin fechas ni funciones).
 */

/** Colecciones de agregados que respalda la base demo. */
export type DemoCollectionName =
  | 'attachments'
  | 'categories'
  | 'claims'
  | 'products'
  | 'reminders'
  | 'stores'
  | 'warranties';

const COLLECTION_NAMES: readonly DemoCollectionName[] = [
  'attachments',
  'categories',
  'claims',
  'products',
  'reminders',
  'stores',
  'warranties',
];

/** Entradas de una colección dentro de un instantáneo (valores clonados). */
interface ClonedCollectionSnapshot {
  readonly entries: ReadonlyArray<readonly [string, unknown]>;
}

/**
 * Estado completo de la base demo en un instante dado. Opaco al llamador:
 * solo se usa con `DemoDatabase.restore`. Los valores están clonados en
 * profundidad, por lo que mutar el estado vivo no altera el instantáneo.
 */
export interface DemoSnapshot {
  readonly collections: Readonly<Record<DemoCollectionName, ClonedCollectionSnapshot>>;
  readonly settings: unknown;
}

/** Copia profunda de valores serializables; tolera `undefined` y `null`. */
function deepClone<T>(value: T): T {
  if (value === undefined) {
    return value;
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

export class DemoDatabase {
  private readonly collections: Record<DemoCollectionName, Map<string, unknown>> = {
    attachments: new Map(),
    categories: new Map(),
    claims: new Map(),
    products: new Map(),
    reminders: new Map(),
    stores: new Map(),
    warranties: new Map(),
  };

  private settings: unknown;

  /**
   * Colección tipada por el adaptador de cada feature.
   *
   * Devuelve SIEMPRE la misma instancia: las escrituras del adaptador son
   * mutaciones de este `Map` y `restore` repuebla la instancia en sitio,
   * de modo que las referencias retenidas siguen válidas tras un rollback.
   */
  collection<T>(name: DemoCollectionName): Map<string, T> {
    return this.collections[name] as Map<string, T>;
  }

  /**
   * Única fila de ajustes; `undefined` mientras no se haya guardado nada
   * (el adaptador devuelve los valores por defecto en ese caso).
   */
  getSettings<T>(): T | undefined {
    return this.settings as T | undefined;
  }

  setSettings<T>(settings: T): void {
    this.settings = settings;
  }

  /** Copia profunda e inmutable del estado actual (punto de rollback). */
  snapshot(): DemoSnapshot {
    const collections = {} as Record<DemoCollectionName, ClonedCollectionSnapshot>;
    for (const name of COLLECTION_NAMES) {
      collections[name] = {
        entries: Array.from(this.collections[name].entries(), ([id, value]) =>
          [id, deepClone(value)] as const,
        ),
      };
    }
    return { collections, settings: deepClone(this.settings) };
  }

  /**
   * Vacía todas las colecciones y la fila de ajustes. Lo usa el seed demo
   * para restablecer el estado en cada arranque (SPEC 11).
   */
  clear(): void {
    for (const name of COLLECTION_NAMES) {
      this.collections[name].clear();
    }
    this.settings = undefined;
  }

  /**
   * Reemplaza el estado actual por el instantáneo, repoblando las MISMAS
   * instancias de los `Map` (las referencias obtenidas con `collection`
   * no se invalidan).
   */
  restore(snapshot: DemoSnapshot): void {
    for (const name of COLLECTION_NAMES) {
      const map = this.collections[name];
      map.clear();
      for (const [id, value] of snapshot.collections[name].entries) {
        map.set(id, deepClone(value));
      }
    }
    this.settings = deepClone(snapshot.settings);
  }
}
