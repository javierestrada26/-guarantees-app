# SPEC 05 — Persistencia SQLite de garantías, recordatorios y reclamaciones

> **Status:** Implementado
> **Depends on:** SPEC 04
> **Date:** 2026-12-05
> **Objective:** Añadir la migración SQLite versión 2 y los mappers y repositorios de `warranties`, `reminders` y `claims` con rehidratación mediante factorías y pruebas unitarias.

---

## Scope

**In:**

- Incrementar `DATABASE_VERSION` de `1` a `2` en `src/shared/infrastructure/sqlite/migrations.ts`.
- Congelar la migración inicial fijando `PRAGMA user_version = 1` de forma explícita dentro de `migrateToV1`.
- Encadenar las migraciones en `runMigrations`:
  - Una base con `user_version = 0` ejecuta V1 y después V2.
  - Una base con `user_version = 1` ejecuta solamente V2.
  - Una base con `user_version >= 2` no ejecuta ninguna sentencia.
- Crear `migrateToV2` dentro de `withTransactionAsync` con las tablas `warranties`, `reminders` y `claims`, sus índices y la actualización a `PRAGMA user_version = 2`.
- Declarar claves foráneas con `ON DELETE RESTRICT`:
  - `warranties.product_id` hacia `products(id)`.
  - `reminders.warranty_id` hacia `warranties(id)`.
  - `claims.warranty_id` hacia `warranties(id)`.
- Crear los índices:
  - `warranties_product_id_idx` sobre `warranties(product_id)`.
  - `reminders_warranty_id_idx` sobre `reminders(warranty_id)`.
  - `claims_warranty_id_idx` sobre `claims(warranty_id)`.
- Añadir checks de invariantes al esquema:
  - `warranties.type` en `manufacturer | store | extended`.
  - `warranties.duration_months` entre `1` y `240`.
  - `warranties.is_archived` en `0 | 1`.
  - `reminders.offset_days` estrictamente positivo.
  - `reminders.status` en `scheduled | sent | cancelled`.
  - `claims.status` en `open | in_progress | resolved | rejected`.
  - Reclamaciones `resolved | rejected` con `resolved_at` informado.
  - Reclamaciones `open | in_progress` con `resolved_at` y `resolution` a `NULL`.
- Persistir `warranties.end_date` y `reminders.fire_at` como columnas derivadas.
- No persistir `WarrantyStatus`.
- Crear mappers bidireccionales:
  - `src/warranties/infrastructure/mappers/warranty.mapper.ts`.
  - `src/reminders/infrastructure/mappers/reminder.mapper.ts`.
  - `src/claims/infrastructure/mappers/claim.mapper.ts`.
- Crear implementaciones de los contratos de SPEC 03:
  - `SQLiteWarrantyRepository` en `src/warranties/infrastructure/repositories/sqlite.warranty-repository.ts`.
  - `SQLiteReminderRepository` en `src/reminders/infrastructure/repositories/sqlite.reminder-repository.ts`.
  - `SQLiteClaimRepository` en `src/claims/infrastructure/repositories/sqlite.claim-repository.ts`.
- Recibir `SQLiteDatabase` por constructor en cada repositorio.
- Obtener el contexto de los padres mediante `INNER JOIN` en cada lectura.
- Rehidratar `Warranty` con `createWarranty` y la fecha de compra unida.
- Rehidratar `Reminder` con `createReminder` y el `end_date` de la garantía unida.
- Rehidratar `Claim` con `openClaim` seguida de `updateClaimStatus`, usando umbral `0`.
- Restringir la rama `DO UPDATE` de cada upsert a los campos mutables.
- Conservar `created_at` (y `opened_at`) al actualizar una fila existente.
- Actualizar `tests/shared/infrastructure/sqlite/migrations.test.ts` para V2 y sus puntos de partida.
- Añadir seis suites nuevas bajo `tests/`: mapper y repositorio de cada una de las tres entidades.
- Utilizar dobles de `SQLiteDatabase`; no ejecutar SQLite nativo real en Jest.

**Out of scope (for future specs):**

- Tablas, mappers y repositorios de `attachments` y `settings` (SPEC 06).
- Modificar entidades, value objects, errores o contratos de dominio.
- Integrar `SQLiteProvider`, `useSQLiteContext` o la apertura de la base en `src/app/_layout.tsx`.
- Casos de uso, composition root o inyección de dependencias de aplicación.
- Conexión singleton compartida.
- Borrados en cascada, métodos `deleteBy*` y transacciones de operaciones de negocio.
- Programación de notificaciones y asignación real de `notification_id`.
- Restricción de unicidad de `(warranty_id, offset_days)`.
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
DATABASE_VERSION = 2;
```

La migración V1 queda congelada con `PRAGMA user_version = 1` explícito.

Una base con `user_version = 0` ejecuta V1 dentro de una transacción y V2 dentro de otra.

Una base con `user_version = 1` ejecuta solamente V2.

Una base con `user_version >= 2` no ejecuta ninguna sentencia.

La versión `2` queda congelada al terminar esta spec. Los cambios posteriores deberán incrementar `user_version`.

### Tablas

```sql
CREATE TABLE warranties (
  id TEXT PRIMARY KEY NOT NULL,
  product_id TEXT NOT NULL,
  type TEXT NOT NULL
    CHECK (type IN ('manufacturer', 'store', 'extended')),
  provider TEXT NOT NULL,
  start_date TEXT NOT NULL,
  duration_months INTEGER NOT NULL
    CHECK (duration_months BETWEEN 1 AND 240),
  end_date TEXT NOT NULL,
  policy_number TEXT,
  coverage TEXT,
  contact_phone TEXT,
  contact_email TEXT,
  is_archived INTEGER NOT NULL
    CHECK (is_archived IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,

  FOREIGN KEY (product_id) REFERENCES products(id)
    ON DELETE RESTRICT
);
```

```sql
CREATE TABLE reminders (
  id TEXT PRIMARY KEY NOT NULL,
  warranty_id TEXT NOT NULL,
  offset_days INTEGER NOT NULL
    CHECK (offset_days > 0),
  fire_at TEXT NOT NULL,
  notification_id TEXT,
  status TEXT NOT NULL
    CHECK (status IN ('scheduled', 'sent', 'cancelled')),
  created_at TEXT NOT NULL,

  FOREIGN KEY (warranty_id) REFERENCES warranties(id)
    ON DELETE RESTRICT
);
```

```sql
CREATE TABLE claims (
  id TEXT PRIMARY KEY NOT NULL,
  warranty_id TEXT NOT NULL,
  issue TEXT NOT NULL,
  status TEXT NOT NULL
    CHECK (status IN ('open', 'in_progress', 'resolved', 'rejected')),
  ticket_number TEXT,
  opened_at TEXT NOT NULL,
  resolved_at TEXT,
  resolution TEXT,
  updated_at TEXT NOT NULL,

  FOREIGN KEY (warranty_id) REFERENCES warranties(id)
    ON DELETE RESTRICT,

  CHECK (
    (status IN ('resolved', 'rejected') AND resolved_at IS NOT NULL)
    OR
    (status IN ('open', 'in_progress')
      AND resolved_at IS NULL
      AND resolution IS NULL)
  )
);
```

Índices:

- `warranties_product_id_idx` sobre `warranties(product_id)`.
- `reminders_warranty_id_idx` sobre `reminders(warranty_id)`.
- `claims_warranty_id_idx` sobre `claims(warranty_id)`.

### Columnas derivadas

- `warranties.end_date` y `reminders.fire_at` se escriben desde la entidad.
- La rehidratación recalcula ambos valores con `createWarranty` y `createReminder`: la columna almacenada nunca es la fuente de verdad en runtime.
- No se comprueba en SQL la igualdad de las fechas derivadas. El ajuste de fin de mes de `addMonths` no se replica con las funciones de fecha de SQLite.
- `WarrantyStatus` no se persiste: se calcula con `getWarrantyStatus` en cada uso.

### Mappers

| Archivo              | Tipos de fila                     | Hacia dominio     | Hacia persistencia        |
| -------------------- | --------------------------------- | ----------------- | ------------------------- |
| `warranty.mapper.ts` | `WarrantyRow`, `WarrantyQueryRow` | `toWarranty(row)` | `toWarrantyRow(warranty)` |
| `reminder.mapper.ts` | `ReminderRow`, `ReminderQueryRow` | `toReminder(row)` | `toReminderRow(reminder)` |
| `claim.mapper.ts`    | `ClaimRow`, `ClaimQueryRow`       | `toClaim(row)`    | `toClaimRow(claim)`       |

Convenciones:

- `WarrantyQueryRow` añade `product_purchase_date`.
- `ReminderQueryRow` añade `warranty_end_date`.
- `ClaimQueryRow` añade las columnas de la garantía unida con prefijo `warranty_` y `product_purchase_date`.
- Las columnas SQLite usan `snake_case`; el dominio conserva su `camelCase` actual.
- Los opcionales de dominio `undefined` se escriben como `NULL`; los valores `NULL` se leen como `undefined`.
- `Warranty.isArchived` se convierte entre `boolean` y `INTEGER 0 | 1`.
- `IsoDate` se persiste como `TEXT` sin cambiar su formato `YYYY-MM-DD`.
- `toWarranty` reconstruye mediante `createWarranty` con la fecha de compra unida y recalcula `endDate`.
- `toReminder` reconstruye mediante `createReminder` con el fin de garantía unido y recalcula `fireAt`.
- `toClaim` reconstruye la `Warranty` unida y aplica `openClaim` seguida de `updateClaimStatus` con umbral `0`.
- Ninguna rehidratación devuelve la fila mediante un cast directo de TypeScript.
- Los errores de las factorías se propagan sin envolverlos.

### Repositorios

Los tres repositorios implementan sus contratos actuales sin añadir métodos.

Operaciones comunes:

- `findById`: usa `getFirstAsync`, devuelve `null` si no existe la fila y rehidrata mediante el mapper.
- `findAll`: usa `getAllAsync`, devuelve todas las filas transformadas y no añade `ORDER BY`.
- `save`: usa `runAsync` con parámetros e inserta o actualiza por conflicto de `id`.
- `delete`: ejecuta `DELETE ... WHERE id = ?`, no comprueba el número de cambios y mantiene la idempotencia.

Consultas por relación:

- `SQLiteWarrantyRepository.findByProductId(productId)`.
- `SQLiteReminderRepository.findByWarrantyId(warrantyId)`.
- `SQLiteClaimRepository.findByWarrantyId(warrantyId)`.

Lecturas con `INNER JOIN`:

- `SQLiteWarrantyRepository` une `products` y selecciona `products.purchase_date AS product_purchase_date`.
- `SQLiteReminderRepository` une `warranties` y selecciona `warranties.end_date AS warranty_end_date`.
- `SQLiteClaimRepository` une `warranties` y `products`, prefija las columnas de garantía con `warranty_` y selecciona `products.purchase_date AS product_purchase_date`.

Columnas actualizables por `save`:

- `Warranty`: `type`, `provider`, `start_date`, `duration_months`, `end_date`, `policy_number`, `coverage`, `contact_phone`, `contact_email`, `is_archived` y `updated_at`. Nunca `product_id` ni `created_at`.
- `Reminder`: `notification_id` y `status`. Nunca `warranty_id`, `offset_days`, `fire_at` ni `created_at`.
- `Claim`: `status`, `resolved_at`, `resolution` y `updated_at`. Nunca `warranty_id`, `issue`, `ticket_number` ni `opened_at`.

---

## Implementation plan

1. Actualizar `migrations.ts` con `DATABASE_VERSION = 2`, el `PRAGMA user_version = 1` explícito de V1, `migrateToV2` y el encadenado por versiones; actualizar `tests/shared/infrastructure/sqlite/migrations.test.ts` para las dos transacciones, los puntos de partida `0`, `1`, `2` y posterior, y los objetos nuevos. Manual test: `npm test` finaliza con código `0`.
2. Crear `warranty.mapper.ts` con `WarrantyRow`, `WarrantyQueryRow`, `toWarranty` y `toWarrantyRow`, incluyendo el recálculo de `endDate`. Manual test: `npx.cmd tsc --noEmit` no añade errores nuevos.
3. Crear `sqlite.warranty-repository.ts` con `SQLiteWarrantyRepository`, las lecturas unidas a `products` y el upsert restringido a los campos modificables.
4. Crear `reminder.mapper.ts` con `ReminderRow`, `ReminderQueryRow`, `toReminder` y `toReminderRow`, incluyendo el recálculo de `fireAt`.
5. Crear `sqlite.reminder-repository.ts` con `SQLiteReminderRepository`, las lecturas unidas a `warranties` y el upsert de `notification_id` y `status`.
6. Crear `claim.mapper.ts` con `ClaimRow`, `ClaimQueryRow`, `toClaim` y `toClaimRow`, reconstruyendo la garantía unida y aplicando `openClaim` más `updateClaimStatus`.
7. Crear `sqlite.claim-repository.ts` con `SQLiteClaimRepository`, las lecturas unidas a `warranties` y `products`, y el upsert de estado y cierre.
8. Crear `tests/warranties/infrastructure/mappers/warranty.mapper.test.ts` y `tests/warranties/infrastructure/repositories/sqlite.warranty-repository.test.ts`, incluyendo joins, recálculo de `endDate`, upsert y propagación de errores.
9. Crear `tests/reminders/infrastructure/mappers/reminder.mapper.test.ts` y `tests/reminders/infrastructure/repositories/sqlite.reminder-repository.test.ts`, incluyendo recálculo de `fireAt`, conversiones `NULL`/`undefined` y el upsert restringido.
10. Crear `tests/claims/infrastructure/mappers/claim.mapper.test.ts` y `tests/claims/infrastructure/repositories/sqlite.claim-repository.test.ts`, incluyendo los cuatro estados, la exigencia de `resolvedAt`, el join doble y el upsert de cierre.

---

## Acceptance criteria

- [x] `DATABASE_VERSION` vale `2` y `migrateToV1` fija `PRAGMA user_version = 1` de forma explícita.
- [x] Una base con `user_version = 0` ejecuta V1 y V2, cada una dentro de su propia `withTransactionAsync`.
- [x] Una base con `user_version = 1` ejecuta solamente V2 y actualiza a `PRAGMA user_version = 2`.
- [x] Una base con `user_version >= 2` no ejecuta ninguna sentencia.
- [x] La migración V2 crea exactamente `warranties`, `reminders` y `claims`.
- [x] Existen los índices `warranties_product_id_idx`, `reminders_warranty_id_idx` y `claims_warranty_id_idx`.
- [x] Las tres claves foráneas usan `ON DELETE RESTRICT`.
- [x] `warranties` restringe `type`, `duration_months` e `is_archived` con checks.
- [x] `reminders` restringe `offset_days` y `status` con checks.
- [x] `claims` restringe `status` y la coherencia entre estados finales y `resolved_at` con checks.
- [x] `warranties.end_date` y `reminders.fire_at` se persisten y se recalculan durante la rehidratación.
- [x] No existe ninguna columna para `WarrantyStatus`.
- [x] Existen los tres mappers y los tres repositorios en las rutas exactas definidas.
- [x] Cada repositorio recibe `SQLiteDatabase` por constructor e implementa su contrato de dominio.
- [x] Las lecturas usan `INNER JOIN` y obtienen el contexto de los padres sin consultas adicionales.
- [x] `toWarranty` reconstruye mediante `createWarranty` con la fecha de compra unida.
- [x] `toReminder` reconstruye mediante `createReminder` con el fin de garantía unido.
- [x] `toClaim` reconstruye mediante `openClaim` y `updateClaimStatus` con umbral `0`.
- [x] Ninguna rehidratación usa un cast directo de fila a entidad.
- [x] `findById` devuelve `null` cuando no encuentra la fila.
- [x] Todas las escrituras y consultas con valores externos utilizan parámetros, no interpolación.
- [x] `save` realiza upsert y no modifica `product_id`, `warranty_id`, `created_at` ni `opened_at` al actualizar.
- [x] El upsert de `Warranty` actualiza solamente los campos modificables y `end_date`.
- [x] El upsert de `Reminder` actualiza solamente `notification_id` y `status`.
- [x] El upsert de `Claim` actualiza solamente `status`, `resolved_at`, `resolution` y `updated_at`.
- [x] `delete` no falla cuando el identificador no existe.
- [x] Los mappers convierten correctamente fechas, opcionales y booleanos.
- [x] Los errores de SQLite y de las factorías llegan al llamador sin wrappers ni valores de fallback.
- [x] Existen las seis suites nuevas bajo `tests/`, con rutas reflejadas desde `src/`.
- [x] `tests/shared/infrastructure/sqlite/migrations.test.ts` cubre los puntos de partida `0`, `1`, `2` y posterior.
- [x] `npm test` ejecuta las 22 suites resultantes (16 existentes y 6 nuevas) con código `0`.
- [x] `npx.cmd tsc --noEmit` no añade errores nuevos respecto al error preexistente documentado.
- [x] No se modifican entidades, value objects, errores, contratos, pantallas ni `src/app/_layout.tsx`.
- [x] No se crean tablas o repositorios de `attachments` y `settings`.
- [x] No se añaden `index.ts`, cascadas, `deleteBy*`, ordenamiento ni paginación.

---

## Decisions

- **Yes:** Persistir `end_date` y `fire_at` y recalcularlos al rehidratar. Las columnas quedan disponibles para consultas relacionales y futuras búsquedas, pero la fuente de verdad sigue siendo la factoría.
- **No:** Confiar ciegamente en las columnas derivadas almacenadas. Una inconsistencia escrita fuera de los repositorios pasaría desapercibida.
- **No:** Omitir las columnas derivadas. Complicaría los joins y las futuras consultas por fecha de vencimiento o disparo.
- **Yes:** `INNER JOIN` en cada lectura. Obtiene el contexto de los padres sin consultas N+1.
- **No:** Consultas adicionales por fila en `findAll`. Multiplicaría los accesos a la base.
- **Yes:** Rehidratar `Claim` con `openClaim` y `updateClaimStatus`. Reutiliza las invariantes existentes sin modificar el dominio.
- **Yes:** Umbral `0` al reconstruir reclamaciones. El umbral solo afecta a la distinción entre `active` y `expiring`, no a la comprobación de expiración.
- **No:** Importar `Settings` en el mapper de `Claim`. Introduciría una dependencia del módulo de configuración en la rehidratación.
- **No:** Añadir una factoría de rehidratación específica para `Claim`. Ampliaría el alcance y modificaría el modelo de dominio.
- **No:** Cast directo de fila a entidad. Los tipos TypeScript no validan datos persistidos en runtime.
- **Yes:** Upserts limitados a los campos mutables. Refleja las transiciones que el dominio ofrece hoy.
- **No:** Actualizar relaciones, `created_at` ni `opened_at` en la rama `DO UPDATE`. El dominio los declara inmutables o no ofrece transición para modificarlos.
- **Yes:** Checks de invariantes en el esquema. Protegen la base frente a escrituras fuera de los repositorios.
- **No:** Validar en SQL la igualdad de `end_date` y `fire_at`. Las reglas de fin de mes de `addMonths` no se replican con las funciones de fecha de SQLite.
- **No:** Restricción de unicidad `(warranty_id, offset_days)`. El dominio actual no la exige y la convertiría en una decisión de negocio encubierta.
- **Yes:** Claves foráneas restrictivas. Mantiene la decisión de SPEC 04 y reserva las cascadas para los casos de uso.
- **No:** `ON DELETE CASCADE`. La orquestación del borrado pertenece a la capa de aplicación.
- **Yes:** Migración incremental V2 con V1 congelada. Evita reescribir la migración inicial ya publicada.
- **No:** Mezclar V1 y V2 en una única transacción. Cada versión queda atómica y reintentable por separado.
- **Yes:** Pruebas unitarias con `SQLiteDatabase` simulado. Reutilizan el harness de Jest sin añadir integración nativa.
- **No:** Pruebas con SQLite real en Jest. Quedan para una entrega posterior explícita.

---

## Risks

| Risk                                                                            | Mitigation                                                                                                            |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Los mocks no ejecutan el SQL contra un motor SQLite real                        | Comprobar sentencias y parámetros en las suites; dejar integración nativa y web para una entrega posterior explícita. |
| Las columnas derivadas divergen si se escribe fuera de los repositorios         | Rehidratar siempre con las factorías y regenerar el valor derivado en el próximo `save`.                              |
| `toClaim` rechaza una reclamación histórica cuya garantía estuviera ya expirada | Tratarlo como fila corrupta y propagar el `DomainValidationError` sin valores de fallback.                            |
| V2 falla después de que V1 comprometió en una base nueva                        | Cada versión es atómica; la próxima apertura reintenta desde `user_version = 1`.                                      |
| Un `JOIN` oculta filas huérfanas                                                | `PRAGMA foreign_keys = ON` en cada conexión y claves `ON DELETE RESTRICT`.                                            |
| Los alias `warranty_*` de `ClaimQueryRow` crecen con la tabla `warranties`      | El mapper construye la `Warranty` en un único helper y las pruebas verifican el SQL exacto.                           |

---

## What is **not** in this spec

- Tablas, mappers y repositorios de adjuntos y configuración.
- Casos de uso y composition root.
- Integración de SQLite con UI o `src/app/_layout.tsx`.
- Conexión singleton.
- Borrado en cascada y métodos `deleteBy*`.
- Programación real de notificaciones.
- Ordenamiento, filtros, búsqueda y paginación.
- Pruebas con SQLite real.
- Cambios en dominio o en los contratos existentes.
- Barrel exports.
- Corrección del error preexistente de `app-tabs.web.tsx`.

Each one of those, if it lands, goes in its own spec.
