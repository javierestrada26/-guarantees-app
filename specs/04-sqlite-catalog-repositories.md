# SPEC 04 — Infraestructura SQLite y repositorios de catálogo

> **Status:** Implementado
> **Depends on:** SPEC 02, SPEC 03
> **Date:** 2026-12-05
> **Objective:** Implementar la persistencia SQLite inicial y los repositorios de categorías, tiendas y productos con mappers bidireccionales, migración versionada y pruebas unitarias.

---

## Scope

**In:**

- Instalar `expo-sqlite` mediante `npx.cmd expo install expo-sqlite`.
- Actualizar `package.json` y `package-lock.json` mediante ese comando.
- Crear `src/shared/infrastructure/sqlite/database.ts`:
  - Exportar `DATABASE_NAME = 'mis-garantias.db'`.
  - Exportar `openDatabase(): Promise<SQLiteDatabase>`.
  - Abrir la base con `openDatabaseAsync`.
  - Activar `PRAGMA foreign_keys = ON` en cada conexión.
  - Ejecutar las migraciones antes de devolver la conexión.
  - No mantener una conexión singleton ni estado global.
- Crear `src/shared/infrastructure/sqlite/migrations.ts`:
  - Definir `DATABASE_VERSION = 1`.
  - Leer y actualizar `PRAGMA user_version`.
  - Ejecutar la migración inicial dentro de `withTransactionAsync`.
  - Crear solamente las tablas `categories`, `stores` y `products`.
  - Crear índices para las consultas por categoría y tienda.
  - Sembrar `SYSTEM_CATEGORY_SEEDS` mediante inserciones idempotentes.
  - Proteger las categorías del sistema contra actualización y borrado mediante triggers.
- Configurar SQLite para web:
  - Crear `metro.config.js` con soporte para recursos `wasm`.
  - Añadir las cabeceras COEP y COOP al middleware de Metro.
  - Configurar esas mismas cabeceras en el plugin `expo-router` de `app.json`.
- Crear mappers bidireccionales:
  - `src/categories/infrastructure/mappers/category.mapper.ts`.
  - `src/stores/infrastructure/mappers/store.mapper.ts`.
  - `src/products/infrastructure/mappers/product.mapper.ts`.
- Crear implementaciones de los contratos de SPEC 03:
  - `SQLiteCategoryRepository` en `src/categories/infrastructure/repositories/sqlite.category-repository.ts`.
  - `SQLiteStoreRepository` en `src/stores/infrastructure/repositories/sqlite.store-repository.ts`.
  - `SQLiteProductRepository` en `src/products/infrastructure/repositories/sqlite.product-repository.ts`.
- Recibir `SQLiteDatabase` por constructor en cada repositorio.
- Usar consultas parametrizadas con `getFirstAsync`, `getAllAsync` y `runAsync`.
- Implementar `save` como upsert mediante `ON CONFLICT(id) DO UPDATE`.
- Conservar `created_at` al actualizar una fila existente.
- Añadir ocho suites Jest bajo `tests/`, reflejando la estructura de `src/`:
  - Una para `database.ts`.
  - Una para `migrations.ts`.
  - Tres para mappers.
  - Tres para repositorios.
- Utilizar dobles de `SQLiteDatabase`; no ejecutar SQLite nativo real en Jest.

**Out of scope (for future specs):**

- Tablas, mappers y repositorios de `warranties`, `reminders`, `claims`, `attachments` y `settings`.
- Las futuras SPEC 05 y SPEC 06:
  - SPEC 05: `warranties`, `reminders` y `claims`.
  - SPEC 06: `attachments` y `settings`.
- Modificar entidades, value objects, errores o contratos de dominio.
- Integrar `SQLiteProvider`, `useSQLiteContext` o la apertura de la base en `src/app/_layout.tsx`.
- Crear casos de uso, composition root o inyección de dependencias de aplicación.
- Implementar una conexión singleton compartida.
- Borrados en cascada, métodos `deleteBy*` y transacciones de operaciones de negocio.
- Filtros genéricos, ordenamiento, búsqueda y paginación.
- Pruebas de integración con SQLite real, pruebas en dispositivo o pruebas E2E.
- Nuevas clases de error de infraestructura.
- Barrel exports (`index.ts`).
- Cambiar la configuración de cobertura de Jest.
- Corregir el error preexistente de `app-tabs.web.tsx`.

---

## Data model

### Versionado

```ts
DATABASE_NAME = "mis-garantias.db";
DATABASE_VERSION = 1;
```

Una base con `user_version = 0` ejecuta la migración inicial.

Una base con `user_version >= 1` no vuelve a ejecutarla.

La versión `1` queda congelada al terminar esta spec. Los cambios posteriores deberán incrementar `user_version`.

### Tablas

```sql
CREATE TABLE categories (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  default_warranty_months INTEGER NOT NULL
    CHECK (default_warranty_months BETWEEN 1 AND 240),
  is_system INTEGER NOT NULL
    CHECK (is_system IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE stores (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  website TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE products (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  brand TEXT,
  model TEXT,
  serial_number TEXT,
  category_id TEXT NOT NULL,
  store_id TEXT,
  purchase_date TEXT NOT NULL,
  purchase_price_amount_cents INTEGER
    CHECK (purchase_price_amount_cents >= 0),
  purchase_price_currency TEXT,
  image_uri TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,

  FOREIGN KEY (category_id) REFERENCES categories(id)
    ON DELETE RESTRICT,

  FOREIGN KEY (store_id) REFERENCES stores(id)
    ON DELETE RESTRICT,

  CHECK (
    (
      purchase_price_amount_cents IS NULL
      AND purchase_price_currency IS NULL
    )
    OR
    (
      purchase_price_amount_cents IS NOT NULL
      AND purchase_price_currency IS NOT NULL
    )
  )
);
```

Índices:

- `products_category_id_idx` sobre `products(category_id)`.
- `products_store_id_idx` sobre `products(store_id)`.

### Protección de categorías del sistema

Triggers:

- `categories_system_update_guard`:
  - Se ejecuta antes de actualizar una fila con `OLD.is_system = 1`.
  - Cancela la operación mediante `RAISE(ABORT, ...)`.
- `categories_system_delete_guard`:
  - Se ejecuta antes de borrar una fila con `OLD.is_system = 1`.
  - Cancela la operación mediante `RAISE(ABORT, ...)`.

La migración importa `SYSTEM_CATEGORY_SEEDS` desde la entidad `Category`.

Las cuatro semillas se insertan con `INSERT OR IGNORE`, usando parámetros y sin duplicar sus valores en `migrations.ts`.

Los errores producidos por los triggers se propagan como errores originales de SQLite.

### Mappers

Cada mapper define su tipo de fila:

- `CategoryRow`.
- `StoreRow`.
- `ProductRow`.

Cada archivo expone dos transformaciones:

| Archivo              | Hacia dominio     | Hacia persistencia        |
| -------------------- | ----------------- | ------------------------- |
| `category.mapper.ts` | `toCategory(row)` | `toCategoryRow(category)` |
| `store.mapper.ts`    | `toStore(row)`    | `toStoreRow(store)`       |
| `product.mapper.ts`  | `toProduct(row)`  | `toProductRow(product)`   |

Convenciones:

- Las columnas SQLite usan `snake_case`.
- Las propiedades de dominio conservan su `camelCase` actual.
- `IsoDate` se persiste como `TEXT` sin cambiar su formato `YYYY-MM-DD`.
- Los opcionales de dominio `undefined` se escriben como `NULL`.
- Los valores `NULL` se leen como `undefined`.
- `Category.isSystem` se convierte entre `boolean` y `INTEGER 0 | 1`.
- `Product.purchasePrice` se descompone en:
  - `purchase_price_amount_cents`.
  - `purchase_price_currency`.
- Un precio ausente utiliza `NULL` en ambas columnas.
- Una fila con solamente una de las dos columnas informada produce `DomainValidationError` en el campo `purchasePrice`.
- La rehidratación utiliza `createCategory`, `createStore` y `createProduct`.
- No se devuelven filas convertidas mediante un simple cast de TypeScript.
- Los errores de las factorías se propagan sin envolverlos.

### Repositorios

Los tres repositorios implementan sus contratos actuales sin añadir métodos.

Operaciones:

- `findById`:
  - Usa `getFirstAsync`.
  - Devuelve `null` si no existe la fila.
  - Rehidrata la entidad mediante el mapper cuando existe.
- `findAll`:
  - Usa `getAllAsync`.
  - Devuelve todas las filas transformadas.
  - No añade `ORDER BY`.
- `save`:
  - Usa `runAsync` con parámetros.
  - Inserta o actualiza por conflicto de `id`.
  - Actualiza los campos modificables.
  - No sobrescribe `created_at`.
- `delete`:
  - Ejecuta `DELETE ... WHERE id = ?`.
  - No comprueba el número de cambios.
  - Mantiene la idempotencia del contrato.
- `SQLiteProductRepository` implementa además:
  - `findByCategoryId(categoryId)`.
  - `findByStoreId(storeId)`.

---

## Implementation plan

1. Instalar `expo-sqlite` con `npx.cmd expo install expo-sqlite` y crear la configuración web en `metro.config.js` y `app.json`.
2. Crear `database.ts` y `migrations.ts` con apertura, `foreign_keys`, migración `user_version = 1`, tres tablas, índices, triggers y categorías semilla.
3. Crear `category.mapper.ts` con `CategoryRow`, `toCategory` y `toCategoryRow`.
4. Crear `sqlite.category-repository.ts` con `SQLiteCategoryRepository` y las cuatro operaciones de `CategoryRepository`.
5. Crear `store.mapper.ts` con conversiones de campos opcionales y rehidratación mediante `createStore`.
6. Crear `sqlite.store-repository.ts` con `SQLiteStoreRepository` y las cuatro operaciones de `StoreRepository`.
7. Crear `product.mapper.ts` con conversiones de opcionales, `Money` y rehidratación mediante `createProduct`.
8. Crear `sqlite.product-repository.ts` con las operaciones comunes y las consultas por categoría y tienda.
9. Crear `tests/shared/infrastructure/sqlite/database.test.ts` y `migrations.test.ts`.
10. Crear las suites del mapper y repositorio de `Category`, incluyendo semillas protegidas, upsert, ausencia y propagación de errores.
11. Crear las suites del mapper y repositorio de `Store`, incluyendo conversiones `NULL`/`undefined`.
12. Crear las suites del mapper y repositorio de `Product`, incluyendo `Money`, claves foráneas, consultas relacionales y upsert.

---

## Acceptance criteria

- [x] `expo-sqlite` aparece en `package.json` y `package-lock.json` tras instalarlo con Expo.
- [x] `metro.config.js` registra `wasm` y las cabeceras `Cross-Origin-Embedder-Policy: credentialless` y `Cross-Origin-Opener-Policy: same-origin`.
- [x] El plugin `expo-router` de `app.json` contiene esas mismas cabeceras sin eliminar la configuración existente.
- [x] `openDatabase()` abre `mis-garantias.db`, activa `foreign_keys` y migra antes de devolver la conexión.
- [x] `openDatabase()` no guarda una instancia global ni una `Promise` memorizada.
- [x] La migración inicial crea exactamente `categories`, `stores` y `products`.
- [x] La migración utiliza `withTransactionAsync` y actualiza `PRAGMA user_version` a `1`.
- [x] Una base con `user_version >= 1` no vuelve a ejecutar la migración inicial.
- [x] Las cuatro `SYSTEM_CATEGORY_SEEDS` se insertan de forma idempotente.
- [x] Los triggers impiden actualizar o borrar categorías con `is_system = 1`.
- [x] `products.category_id` y `products.store_id` tienen claves foráneas con `ON DELETE RESTRICT`.
- [x] Existen los índices `products_category_id_idx` y `products_store_id_idx`.
- [x] Existen los tres mappers y los tres repositorios en las rutas exactas definidas.
- [x] Cada repositorio recibe `SQLiteDatabase` por constructor e implementa su contrato de dominio.
- [x] `findById` devuelve `null` cuando no encuentra una fila.
- [x] Todas las escrituras y consultas con valores externos utilizan parámetros, no interpolación.
- [x] `save` realiza upsert y no modifica `created_at` al actualizar.
- [x] `delete` no falla cuando el identificador no existe.
- [x] `SQLiteProductRepository` implementa `findByCategoryId` y `findByStoreId`.
- [x] Los mappers convierten correctamente fechas, opcionales, booleanos y `Money`.
- [x] La rehidratación pasa por las factorías de dominio.
- [x] Un `Money` parcialmente persistido produce `DomainValidationError` en `purchasePrice`.
- [x] Los errores de SQLite y de las factorías llegan al llamador sin wrappers ni valores de fallback.
- [x] Existen las ocho suites nuevas bajo `tests/`, con rutas reflejadas desde `src/`.
- [x] `npm test` ejecuta las ocho suites nuevas y las ocho suites existentes con código `0`.
- [x] `npx.cmd tsc --noEmit` no añade errores nuevos respecto al error preexistente documentado.
- [x] No se modifican entidades, value objects, contratos, pantallas ni `src/app/_layout.tsx`.
- [x] No se crean tablas o repositorios de los otros cinco módulos.
- [x] No se añaden `index.ts`, cascadas, `deleteBy*`, ordenamiento ni paginación.

---

## Decisions

- **Yes:** Dividir el trabajo en tres specs. La implementación completa atraviesa ocho módulos y una sola entrega dificultaría su revisión.
- **No:** Implementar los ocho repositorios en SPEC 04. Esta entrega termina con tres módulos completamente implementados.
- **Yes:** Infraestructura por feature. Los mappers y repositorios quedan junto al módulo al que pertenecen.
- **No:** Concentrar todos los adaptadores en `shared/infrastructure`. Solo la apertura y las migraciones son compartidas.
- **Yes:** Inyección de `SQLiteDatabase` por constructor. Mantiene los repositorios independientes de React y facilita las pruebas.
- **No:** `SQLiteProvider` o acceso a `useSQLiteContext` dentro de repositorios. Son preocupaciones de composición y presentación.
- **Yes:** `openDatabase()` explícita y sin caché global. La futura composición controlará el ciclo de vida.
- **No:** Singleton dentro de los repositorios o en `database.ts`. Introduciría estado global prematuro.
- **Yes:** Migración inicial limitada a tres tablas. Cada spec posterior añadirá una versión incremental.
- **No:** Crear las ocho tablas por adelantado. El esquema crecerá junto con sus adaptadores.
- **Yes:** `PRAGMA user_version` y `withTransactionAsync`. La API está disponible en Android, iOS y web.
- **No:** `withExclusiveTransactionAsync`. No está soportada en web y la apertura explícita evita uso concurrente durante la migración.
- **Yes:** Claves foráneas restrictivas. Impiden referencias huérfanas sin introducir cascadas en persistencia.
- **No:** `ON DELETE CASCADE`. SPEC 03 reserva las cascadas para futuros casos de uso.
- **Yes:** Sembrar y proteger las categorías del sistema. Sus semillas son deterministas y su inmutabilidad forma parte del modelo existente.
- **Yes:** Protección mediante triggers. La región protegida queda garantizada incluso fuera del repositorio.
- **No:** Ignorar silenciosamente actualizaciones o borrados de categorías del sistema. SQLite rechazará la operación.
- **Yes:** Mappers bidireccionales y factorías de dominio. La conversión y validación quedan fuera del SQL de los repositorios.
- **No:** Cast directo de `Row` a entidad. Los tipos TypeScript no validan datos persistidos en runtime.
- **Yes:** `NULL`, enteros `0/1`, fechas `TEXT` y `Money` en dos columnas. Evita serializaciones JSON innecesarias.
- **No:** Guardar `Money` como JSON. Las columnas separadas permiten constraints y consultas futuras.
- **Yes:** Propagar errores originales. No se ocultan datos corruptos ni errores de integridad.
- **No:** `InfrastructureError` o convertir filas inválidas en `null`. La ausencia y la corrupción son estados distintos.
- **Yes:** Pruebas unitarias con `SQLiteDatabase` simulado. Reutilizan Jest sin añadir un harness nativo.
- **No:** Añadir dependencias SQLite alternativas para ejecutar integración en Node. Quedan fuera de esta entrega.

---

## Risks

| Risk                                                                       | Mitigation                                                                                                                  |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Los mocks no ejecutan el SQL contra un motor SQLite real                   | Comprobar sentencias y parámetros en las suites; dejar integración nativa y web para una entrega posterior explícita.       |
| Las cabeceras COEP/COOP pueden afectar a recursos web de terceros          | Mantener exactamente los valores documentados por Expo y verificar los recursos externos cuando se haga la prueba web real. |
| Cambiar la migración `1` después de publicarla dejaría bases incompatibles | Congelar la migración al aprobar SPEC 04 y usar versiones incrementales en SPEC 05 y SPEC 06.                               |
| `withTransactionAsync` puede incluir consultas concurrentes externas       | Ejecutar la migración antes de devolver la conexión desde `openDatabase()` y no exponerla durante ese proceso.              |
| Una fila de precio contiene solamente importe o moneda                     | Constraint de paridad en la tabla y `DomainValidationError` durante la hidratación.                                         |
| El llamador abre conexiones sin cerrarlas                                  | Mantener `openDatabase()` explícita y asignar su ciclo de vida a la futura composición de aplicación.                       |

---

## What is **not** in this spec

- Repositorios o tablas de garantías, recordatorios, reclamaciones, adjuntos y configuración.
- Integración de SQLite con UI o `src/app/_layout.tsx`.
- Casos de uso y composition root.
- Conexión singleton.
- Borrado en cascada y métodos `deleteBy*`.
- Ordenamiento, filtros, búsqueda y paginación.
- Pruebas con SQLite real.
- Cambios en dominio o en los contratos existentes.
- Barrel exports.
- Corrección del error preexistente de `app-tabs.web.tsx`.

Each one of those, if it lands, goes in its own spec.
