# SPEC 06 — Persistencia SQLite de adjuntos y configuración

> **Status:** Implementado
> **Depends on:** SPEC 05
> **Date:** 2026-12-06
> **Objective:** Añadir la migración SQLite versión 3 y los mappers y repositorios de `attachments` y `settings` con rehidratación mediante factorías y pruebas unitarias.

---

## Scope

**In:**

- Incrementar `DATABASE_VERSION` de `2` a `3` en `src/shared/infrastructure/sqlite/migrations.ts`.
- Mantener congeladas las migraciones V1 y V2.
- Crear `migrateToV3` dentro de `withTransactionAsync` con las tablas `attachments` y `settings`, el índice de adjuntos por dueño y la actualización a `PRAGMA user_version = 3`.
- Encadenar las migraciones en `runMigrations`:
  - Una base con `user_version = 0` ejecuta V1, V2 y V3.
  - Una base con `user_version = 1` ejecuta V2 y V3.
  - Una base con `user_version = 2` ejecuta solamente V3.
  - Una base con `user_version >= 3` no ejecuta ninguna sentencia.
- Persistir la asociación polimórfica de `Attachment` mediante `owner_type` y `owner_id`.
- No declarar claves foráneas ni triggers para la asociación polimórfica.
- Crear `attachments_owner_type_owner_id_idx` sobre `attachments(owner_type, owner_id)`.
- Añadir checks de invariantes de `Attachment`:
  - `owner_type` en `product | warranty | claim`.
  - `owner_id` no vacío después de recortarlo.
  - `kind` en `receipt | invoice | warranty_card | manual | photo | other`.
  - `size_bytes` entre `1` y `10_485_760`.
  - `mime_type` igual a `application/pdf` o con formato `image/*` y subtipo no vacío.
- Crear `settings` como tabla singleton con una única fila posible de `id = 1`.
- Persistir `Settings.reminderOffsetsDays` como texto JSON en `reminder_offsets_days`.
- Añadir checks de invariantes de `Settings`:
  - `currency` entre las monedas soportadas por el dominio.
  - `theme` en `system | light | dark`.
  - `notifications_enabled` en `0 | 1`.
  - `expiring_threshold_days >= 0`.
  - `reminder_offsets_days` con JSON válido y tipo raíz `array`.
- No insertar una fila inicial de `settings` durante la migración.
- Crear mappers bidireccionales:
  - `src/attachments/infrastructure/mappers/attachment.mapper.ts`.
  - `src/settings/infrastructure/mappers/settings.mapper.ts`.
- Crear implementaciones de los contratos de SPEC 03:
  - `SQLiteAttachmentRepository` en `src/attachments/infrastructure/repositories/sqlite.attachment-repository.ts`.
  - `SQLiteSettingsRepository` en `src/settings/infrastructure/repositories/sqlite.settings-repository.ts`.
- Recibir `SQLiteDatabase` por constructor en ambos repositorios.
- Rehidratar `Attachment` mediante `createAttachment` y `Settings` mediante `createSettings`.
- Convertir JSON mal formado o cuyo valor raíz no sea un array en `DomainValidationError` para el campo `reminderOffsetsDays`.
- Delegar la validación de los elementos del array a `createSettings` y propagar sus errores sin envolverlos.
- Devolver `DEFAULT_SETTINGS` desde `SQLiteSettingsRepository.get()` únicamente cuando no exista la fila singleton.
- Actualizar `tests/shared/infrastructure/sqlite/migrations.test.ts` para V3 y todos sus puntos de partida.
- Añadir cuatro suites nuevas bajo `tests/`: mapper y repositorio de cada uno de los dos módulos.
- Utilizar dobles de `SQLiteDatabase`; no ejecutar SQLite nativo real en Jest.

**Out of scope (for future specs):**

- Copiar, mover, abrir o borrar archivos físicos de adjuntos.
- Integrar `expo-file-system` u otro almacenamiento de archivos.
- Integrar `SQLiteProvider`, `useSQLiteContext` o la apertura de la base en `src/app/_layout.tsx`.
- Casos de uso, composition root o inyección de dependencias de aplicación.
- Conexión singleton compartida.
- Claves foráneas, triggers de integridad o borrados en cascada para la asociación polimórfica de adjuntos.
- Métodos `deleteBy*` y transacciones de operaciones de negocio.
- Sembrar `DEFAULT_SETTINGS` en la base.
- Modificar entidades, value objects, errores o contratos de dominio.
- Filtros genéricos, ordenamiento, búsqueda, paginación o restricciones de unicidad adicionales.
- Una tabla hija para offsets de recordatorios o una tabla genérica clave-valor.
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
DATABASE_VERSION = 3;
```

Las versiones `1` y `2` quedan congeladas.

Cada migración se ejecuta dentro de su propia transacción y termina fijando explícitamente su versión.

Una base nueva abre y compromete tres transacciones: V1, V2 y V3.

Una base con `user_version = 1` ejecuta V2 y después V3.

Una base con `user_version = 2` ejecuta solamente V3.

Una base con `user_version >= 3` no ejecuta ninguna sentencia.

La versión `3` quedará congelada al terminar esta spec. Los cambios posteriores deberán incrementar `user_version`.

### Tabla `attachments`

```sql
CREATE TABLE attachments (
  id TEXT PRIMARY KEY NOT NULL,
  owner_type TEXT NOT NULL
    CHECK (owner_type IN ('product', 'warranty', 'claim')),
  owner_id TEXT NOT NULL
    CHECK (length(trim(owner_id)) > 0),
  kind TEXT NOT NULL
    CHECK (kind IN (
      'receipt', 'invoice', 'warranty_card',
      'manual', 'photo', 'other'
    )),
  file_uri TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL
    CHECK (
      mime_type = 'application/pdf'
      OR mime_type GLOB 'image/?*'
    ),
  size_bytes INTEGER NOT NULL
    CHECK (size_bytes BETWEEN 1 AND 10485760),
  created_at TEXT NOT NULL
);
```

Índice:

```sql
CREATE INDEX attachments_owner_type_owner_id_idx
ON attachments(owner_type, owner_id);
```

La tabla no contiene `product_id`, `warranty_id` ni `claim_id` separados.

La asociación `(owner_type, owner_id)` no declara una clave foránea porque puede apuntar a tres tablas diferentes.

`file_uri` identifica la ubicación del archivo, pero esta spec solamente persiste sus metadatos.

### Tabla `settings`

```sql
CREATE TABLE settings (
  id INTEGER PRIMARY KEY NOT NULL
    CHECK (id = 1),
  currency TEXT NOT NULL
    CHECK (currency IN ('MXN', 'USD', 'EUR', 'COP', 'ARS', 'CLP', 'PEN')),
  locale TEXT NOT NULL,
  reminder_offsets_days TEXT NOT NULL
    CHECK (
      json_valid(reminder_offsets_days)
      AND json_type(reminder_offsets_days) = 'array'
    ),
  notifications_enabled INTEGER NOT NULL
    CHECK (notifications_enabled IN (0, 1)),
  theme TEXT NOT NULL
    CHECK (theme IN ('system', 'light', 'dark')),
  expiring_threshold_days INTEGER NOT NULL
    CHECK (expiring_threshold_days >= 0)
);
```

La restricción de `id` limita la tabla a la fila singleton `1`.

La migración no inserta esa fila. La primera llamada a `save` la crea.

El check JSON garantiza validez sintáctica y tipo raíz `array`; no valida que los elementos sean enteros positivos.

La validación de los elementos pertenece a `createSettings`.

### Mappers

| Archivo                | Tipo de fila    | Hacia dominio       | Hacia persistencia            |
| ---------------------- | --------------- | ------------------- | ----------------------------- |
| `attachment.mapper.ts` | `AttachmentRow` | `toAttachment(row)` | `toAttachmentRow(attachment)` |
| `settings.mapper.ts`   | `SettingsRow`   | `toSettings(row)`   | `toSettingsRow(settings)`     |

Convenciones comunes:

- Las columnas SQLite usan `snake_case`; el dominio conserva su `camelCase` actual.
- `IsoDate` se persiste como `TEXT` sin cambiar su formato `YYYY-MM-DD`.
- Ninguna rehidratación devuelve la fila mediante un cast directo de TypeScript.
- Los errores de las factorías se propagan sin envolverlos.

`AttachmentRow` contiene exactamente las columnas de la tabla `attachments`.

`toAttachment` reconstruye la entidad mediante `createAttachment`.

`toAttachmentRow` conserva `createdAt` en `created_at` y no añade campos derivados.

`SettingsRow` contiene las siete columnas de la tabla `settings`, incluido `id`.

`toSettings` realiza estas operaciones:

1. Ejecuta `JSON.parse` sobre `reminder_offsets_days` de forma aislada.
2. Comprueba mediante `Array.isArray` que el valor obtenido sea un array.
3. Lanza `DomainValidationError` con campo `reminderOffsetsDays` si el JSON es inválido o el valor raíz no es un array.
4. Llama a `createSettings` fuera del bloque que normaliza esos dos errores.
5. Convierte `notifications_enabled` de `0 | 1` a `boolean`.

Los errores producidos por `createSettings` al validar moneda, tema, umbral o elementos del array no se transforman.

`toSettingsRow` realiza estas operaciones:

- Asigna siempre `id = 1`.
- Serializa `reminderOffsetsDays` con `JSON.stringify`.
- Convierte `notificationsEnabled` a `1 | 0`.
- Conserva `currency`, `locale`, `theme` y `expiringThresholdDays` con sus equivalencias `snake_case`.

El recorrido bidireccional conserva el orden y los duplicados de `reminderOffsetsDays`, incluido el caso de array vacío.

### Repositorios

Los dos repositorios implementan sus contratos actuales sin añadir métodos.

`SQLiteAttachmentRepository` implementa:

- `findById`: usa `getFirstAsync`, devuelve `null` si no existe la fila y rehidrata mediante `toAttachment`.
- `findAll`: usa `getAllAsync`, devuelve todas las filas transformadas y no añade `ORDER BY`.
- `findByOwner(ownerType, ownerId)`: consulta por `owner_type` y `owner_id` con parámetros y utiliza el índice compuesto.
- `save`: usa `runAsync` e inserta o actualiza por conflicto de `id`.
- `delete`: ejecuta `DELETE FROM attachments WHERE id = ?`, no comprueba el número de cambios y mantiene la idempotencia.

La rama `DO UPDATE` de `SQLiteAttachmentRepository.save` actualiza:

- `owner_type`.
- `owner_id`.
- `kind`.
- `file_uri`.
- `file_name`.
- `mime_type`.
- `size_bytes`.

Nunca actualiza `id` ni `created_at`.

`SQLiteSettingsRepository` implementa:

- `get`: lee la fila `id = 1` mediante `getFirstAsync`; devuelve `DEFAULT_SETTINGS` si no existe y `toSettings(row)` si existe.
- `save`: usa `runAsync` e inserta o actualiza por conflicto de `id` la fila singleton.

La rama `DO UPDATE` de `SQLiteSettingsRepository.save` actualiza `currency`, `locale`, `reminder_offsets_days`, `notifications_enabled`, `theme` y `expiring_threshold_days`.

Todas las consultas con valores externos utilizan parámetros, no interpolación.

Los errores de SQLite llegan al llamador sin wrappers ni valores de fallback.

---

## Implementation plan

1. Actualizar `migrations.ts` con `DATABASE_VERSION = 3`, `migrateToV3` y el encadenado por versiones; actualizar `tests/shared/infrastructure/sqlite/migrations.test.ts` para los puntos de partida `0`, `1`, `2`, `3` y posterior, las tres transacciones de una base nueva y los objetos nuevos. Manual test: `npm test` finaliza con código `0`.
2. Crear `attachment.mapper.ts` con `AttachmentRow`, `toAttachment` y `toAttachmentRow`, incluyendo la rehidratación mediante `createAttachment`. Manual test: `npx.cmd tsc --noEmit` no añade errores nuevos.
3. Crear `sqlite.attachment-repository.ts` con `SQLiteAttachmentRepository`, las operaciones comunes, `findByOwner` y el upsert que conserva `created_at`.
4. Crear `tests/attachments/infrastructure/mappers/attachment.mapper.test.ts` y `tests/attachments/infrastructure/repositories/sqlite.attachment-repository.test.ts`, incluyendo recorridos bidireccionales, validación de filas corruptas, consulta por dueño, upsert completo, conservación de `created_at`, borrado idempotente y propagación de errores. Manual test: `npm test` ejecuta 24 suites con código `0`.
5. Crear `settings.mapper.ts` con `SettingsRow`, `toSettings` y `toSettingsRow`, incluyendo JSON, booleanos, el identificador singleton y la normalización de errores de estructura JSON.
6. Crear `sqlite.settings-repository.ts` con `SQLiteSettingsRepository`, el fallback exclusivo por ausencia y el upsert de todos los ajustes sobre `id = 1`.
7. Crear `tests/settings/infrastructure/mappers/settings.mapper.test.ts` y `tests/settings/infrastructure/repositories/sqlite.settings-repository.test.ts`, incluyendo arrays ordenados, duplicados y vacíos, JSON corrupto, raíz no array, errores de factoría, conversión booleana, fallback por ausencia, rechazo por corrupción y upsert singleton. Manual test: `npm test` ejecuta las 26 suites resultantes con código `0`.

---

## Acceptance criteria

- [x] `DATABASE_VERSION` vale `3` y las migraciones V1 y V2 permanecen congeladas.
- [x] Una base con `user_version = 0` ejecuta V1, V2 y V3, cada una dentro de su propia `withTransactionAsync`.
- [x] Una base con `user_version = 1` ejecuta V2 y V3, en ese orden.
- [x] Una base con `user_version = 2` ejecuta solamente V3.
- [x] Una base con `user_version >= 3` no ejecuta ninguna sentencia.
- [x] La migración V3 crea exactamente `attachments` y `settings`.
- [x] La migración V3 termina fijando explícitamente `PRAGMA user_version = 3`.
- [x] Existe `attachments_owner_type_owner_id_idx` sobre `(owner_type, owner_id)`.
- [x] `attachments` restringe `owner_type`, `owner_id`, `kind`, `size_bytes` y `mime_type` con checks.
- [x] El check de MIME admite `application/pdf` e `image/*` con subtipo no vacío.
- [x] La asociación polimórfica utiliza solamente `owner_type` y `owner_id`, sin claves foráneas ni triggers.
- [x] `settings.id` solamente admite el valor `1`.
- [x] `settings` restringe moneda, tema, booleano de notificaciones, umbral y JSON de offsets con checks.
- [x] El check de offsets exige JSON válido con raíz de tipo array.
- [x] La migración V3 no inserta `DEFAULT_SETTINGS` ni ninguna otra fila de configuración.
- [x] Existen los dos mappers y los dos repositorios en las rutas exactas definidas.
- [x] Cada repositorio recibe `SQLiteDatabase` por constructor e implementa su contrato de dominio.
- [x] `toAttachment` rehidrata mediante `createAttachment` y `toSettings` mediante `createSettings`.
- [x] Ninguna rehidratación usa un cast directo de fila a entidad.
- [x] JSON mal formado produce `DomainValidationError` en `reminderOffsetsDays`.
- [x] JSON válido con raíz distinta de array produce `DomainValidationError` en `reminderOffsetsDays`.
- [x] Los elementos del array se validan con `createSettings` y sus errores se propagan sin envolverlos.
- [x] `notificationsEnabled` se convierte correctamente entre `boolean` e `INTEGER 0 | 1`.
- [x] Los mappers de configuración conservan orden, duplicados y arrays vacíos en los recorridos bidireccionales.
- [x] `toSettingsRow` fija siempre `id = 1`.
- [x] `SQLiteAttachmentRepository.findByOwner` consulta por ambas columnas con parámetros.
- [x] Las consultas múltiples no añaden `ORDER BY`.
- [x] `SQLiteAttachmentRepository.save` realiza upsert y actualiza dueño, tipo y metadatos sin modificar `created_at`.
- [x] `SQLiteAttachmentRepository.delete` elimina solamente la fila indicada y no falla cuando el identificador no existe.
- [x] `SQLiteSettingsRepository.get` devuelve `DEFAULT_SETTINGS` únicamente cuando no existe la fila singleton.
- [x] `SQLiteSettingsRepository.get` propaga los errores de una fila corrupta sin devolver valores por defecto.
- [x] `SQLiteSettingsRepository.save` realiza upsert sobre `id = 1` y actualiza los seis ajustes.
- [x] Todas las escrituras y consultas con valores externos utilizan parámetros, no interpolación.
- [x] Los errores de SQLite llegan al llamador sin wrappers ni valores de fallback.
- [x] Existen las cuatro suites nuevas bajo `tests/`, con rutas reflejadas desde `src/`.
- [x] `tests/shared/infrastructure/sqlite/migrations.test.ts` cubre los puntos de partida `0`, `1`, `2`, `3` y posterior.
- [x] `npm test` ejecuta las 26 suites resultantes (22 existentes y 4 nuevas) con código `0`.
- [x] `npx.cmd tsc --noEmit` no añade errores nuevos respecto al error preexistente documentado.
- [x] No se modifican entidades, value objects, errores, contratos, pantallas ni `src/app/_layout.tsx`.
- [x] No se añaden operaciones sobre archivos físicos, semillas de configuración, claves foráneas polimórficas, `index.ts`, cascadas, `deleteBy*`, ordenamiento ni paginación.

---

## Decisions

- **Yes:** Migración incremental V3 con V1 y V2 congeladas. Mantiene el versionado establecido y evita reescribir migraciones publicadas.
- **No:** Mezclar V3 con una versión anterior. Cada versión queda atómica y reintentable por separado.
- **Yes:** `owner_type + owner_id` para la asociación polimórfica. Refleja directamente el modelo de dominio y mantiene una única consulta por dueño.
- **No:** Tres claves foráneas opcionales. Exigirían columnas, checks, consultas e índices adicionales para cada tipo de dueño.
- **No:** Triggers de integridad polimórfica. Incrementarían la complejidad de la migración y la orquestación de referencias pertenece a futuras operaciones de aplicación.
- **Yes:** Índice compuesto `(owner_type, owner_id)`. Da soporte directo a `findByOwner`.
- **Yes:** Upsert de todos los campos mutables del adjunto excepto `created_at`. Replica el comportamiento de `Product` y permite corregir metadatos o reasignar el dueño mediante el contrato existente.
- **No:** Convertir el dueño en inmutable solamente en persistencia. El contrato y la entidad no establecen esa restricción.
- **Yes:** Tabla singleton con `id = 1`. Impide múltiples configuraciones sin añadir lógica de repositorio.
- **No:** CRUD completo para `Settings`. El contrato de dominio ya define exclusivamente `get` y `save`.
- **Yes:** `reminder_offsets_days` como JSON. Los offsets se leen y escriben como parte atómica del singleton.
- **No:** Tabla hija o modelo clave-valor. Añadirían consultas y escrituras sin responder a una necesidad actual.
- **Yes:** No sembrar la configuración por defecto. El fallback por ausencia ya pertenece al contrato y la primera escritura crea la fila.
- **No:** Insertar `DEFAULT_SETTINGS` en V3. Duplicaría valores del dominio en la migración y haría innecesario el camino de ausencia.
- **Yes:** Checks completos en el esquema. Protegen los valores persistidos frente a escrituras fuera de los repositorios.
- **No:** Limitar la validación a los mappers. Se perdería la protección estructural ofrecida por SQLite.
- **Yes:** Validar en SQL solamente la sintaxis y la raíz array del JSON. La comprobación de enteros positivos pertenece a `createSettings`.
- **Yes:** `DomainValidationError` en `reminderOffsetsDays` para JSON mal formado o raíz no array. Ambos casos representan el mismo dato persistido inválido.
- **No:** Devolver `SyntaxError` o `TypeError` según la forma de corrupción. Expondría detalles accidentales del mecanismo de serialización.
- **Yes:** `DEFAULT_SETTINGS` solamente ante ausencia. La corrupción no debe confundirse con una configuración todavía no guardada.
- **No:** Fallback ante cualquier error. Ocultaría datos inválidos y errores de infraestructura.
- **Yes:** Persistir solamente metadatos de adjuntos. El repositorio SQLite no adquiere responsabilidades del sistema de archivos.
- **Yes:** Pruebas unitarias con `SQLiteDatabase` simulado. Reutilizan el harness de Jest sin añadir integración nativa.
- **No:** Pruebas con SQLite real en Jest. Quedan para una entrega posterior explícita.

---

## Risks

| Risk                                                                                      | Mitigation                                                                                                                              |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| La ausencia de claves foráneas permite adjuntos huérfanos                                 | Documentar que la integridad y el borrado por dueño se orquestarán en futuros casos de uso; no ocultar el riesgo mediante una falsa FK. |
| Los mocks no ejecutan el SQL contra un motor SQLite real                                  | Comprobar sentencias, checks y parámetros en las suites; dejar integración nativa y web para una entrega posterior explícita.           |
| Los checks de enums deberán cambiar si el dominio añade monedas, temas o tipos de adjunto | Actualizar dominio y esquema conjuntamente mediante una nueva migración versionada.                                                     |
| El check SQL de JSON no valida enteros positivos dentro del array                         | Rehidratar siempre mediante `createSettings` y cubrir elementos inválidos en las pruebas del mapper.                                    |
| Una fila singleton corrupta impide leer la configuración                                  | Propagar un error explícito y no sustituirla silenciosamente por `DEFAULT_SETTINGS`.                                                    |
| `delete` de un adjunto no elimina su archivo físico                                       | Mantener esta responsabilidad fuera de SQLite y asignarla a una futura abstracción de almacenamiento de archivos.                       |

---

## What is **not** in this spec

- Gestión de archivos físicos o integración de `expo-file-system`.
- Casos de uso y composition root.
- Integración de SQLite con UI o `src/app/_layout.tsx`.
- Conexión singleton.
- Claves foráneas o triggers para el dueño polimórfico.
- Borrado en cascada y métodos `deleteBy*`.
- Semilla de `DEFAULT_SETTINGS`.
- Tabla hija de offsets o persistencia clave-valor.
- Ordenamiento, filtros, búsqueda, paginación o unicidad adicional.
- Pruebas con SQLite real.
- Cambios en dominio o en los contratos existentes.
- Barrel exports.
- Corrección del error preexistente de `app-tabs.web.tsx`.

Each one of those, if it lands, goes in its own spec.
