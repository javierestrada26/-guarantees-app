# SPEC 08 — Casos de uso de garantías, recordatorios y reclamaciones

> **Status:** Implementado
> **Depends on:** SPEC 07
> **Date:** 2026-12-06
> **Objective:** Implementar y probar los 19 casos de uso de garantías, recordatorios y reclamaciones, incluyendo planificación transaccional de recordatorios, transiciones de estado y borrado en cascada de garantías y reclamaciones.

---

## Scope

**In:**

- Reutilizar los puertos y errores compartidos creados en SPEC 07:
  - `Clock` en `src/shared/domain/services/clock.ts`.
  - `IdGenerator` en `src/shared/domain/services/id-generator.ts`.
  - `TransactionManager` en `src/shared/application/ports/transaction-manager.ts`.
  - `NotFoundError` y `ConflictError` en `src/shared/application/errors/application.errors.ts`.
- Implementar una clase por intención, con dependencias inyectadas por constructor y un método `execute`.
- Definir los tipos de entrada y salida en el mismo archivo de cada caso de uso; no crear DTO ni archivos de dependencias separados.
- Crear seis casos de uso en `src/warranties/application/use-cases/`:
  - `create-warranty.use-case.ts`.
  - `update-warranty.use-case.ts`.
  - `delete-warranty.use-case.ts`.
  - `get-warranty-by-id.use-case.ts`.
  - `list-warranties.use-case.ts`.
  - `list-warranties-by-product.use-case.ts`.
- Crear siete casos de uso en `src/reminders/application/use-cases/`:
  - `schedule-warranty-reminders.use-case.ts`.
  - `cancel-reminder.use-case.ts`.
  - `mark-reminder-as-sent.use-case.ts`.
  - `delete-reminder.use-case.ts`.
  - `get-reminder-by-id.use-case.ts`.
  - `list-reminders.use-case.ts`.
  - `list-reminders-by-warranty.use-case.ts`.
- Crear seis casos de uso en `src/claims/application/use-cases/`:
  - `open-claim.use-case.ts`.
  - `update-claim-status.use-case.ts`.
  - `delete-claim.use-case.ts`.
  - `get-claim-by-id.use-case.ts`.
  - `list-claims.use-case.ts`.
  - `list-claims-by-warranty.use-case.ts`.
- Fijar `isArchived = false` en toda garantía nueva.
- Validar la existencia del producto al crear o actualizar una garantía.
- Rechazar un cambio real de `startDate` o `durationMonths` cuando la garantía tenga recordatorios.
- No modificar recordatorios al archivar o desarchivar una garantía.
- Planificar recordatorios a partir de `Settings.reminderOffsetsDays`, omitiendo offsets ya existentes en cualquier estado y fechas de disparo pasadas.
- Devolver una lista vacía cuando `Settings.notificationsEnabled` sea `false`.
- Conservar el orden y los duplicados de `Settings.reminderOffsetsDays` dentro de una misma ejecución.
- Ejecutar la planificación de recordatorios dentro de una única transacción.
- Permitir las transiciones que hoy permiten `cancelReminder`, `markReminderAsSent` y `updateClaimStatus`, sin restricciones adicionales.
- Exigir `resolvedAt` en la entrada al pasar una reclamación a `resolved` o `rejected`.
- Ejecutar el borrado de una garantía y de una reclamación con sus adjuntos dentro de `TransactionManager`.
- Añadir 19 suites unitarias bajo `tests/`, reflejando la ruta de cada caso de uso desde `src/`.
- Utilizar dobles de los puertos; no ejecutar SQLite nativo real en Jest.

**Out of scope (for future specs):**

- Casos de uso de adjuntos y configuración (SPEC 09).
- `NotificationScheduler`, programación real de notificaciones y asignación de `notificationId`.
- Cancelar notificaciones externas ya programadas.
- Copiar, mover, abrir o borrar archivos físicos de adjuntos.
- Implementaciones concretas de `Clock`, `IdGenerator` o `TransactionManager`.
- Composition root, proveedores de dependencias o conexión con los repositorios SQLite.
- Pantallas, hooks, controladores, componentes o cambios en `src/app/`.
- Modificar entidades, value objects, errores de dominio, contratos de repositorio, mappers, repositorios o migraciones.
- Añadir métodos `deleteBy*`, claves foráneas nuevas, triggers o migraciones.
- Filtros genéricos, búsqueda, ordenamiento y paginación.
- Un caso de uso para crear manualmente un recordatorio individual.
- Modificar `offsetDays` o `warrantyId` de un recordatorio existente.
- Cancelar o replanificar automáticamente los recordatorios al archivar una garantía.
- Restringir transiciones de estado más allá de las invariantes actuales del dominio.
- Pruebas de integración con SQLite real, pruebas en dispositivo o pruebas E2E.
- Barrel exports (`index.ts`).
- Cambiar la configuración de Jest o de cobertura.
- Corregir el error preexistente de `app-tabs.web.tsx`.

---

## Data model

Esta spec no introduce ni modifica entidades de dominio. Reutiliza las entidades, factorías y contratos de SPEC 01 y SPEC 03, y los puertos compartidos de SPEC 07.

### Entradas y salidas

```ts
// src/warranties/application/use-cases/create-warranty.use-case.ts
type CreateWarrantyInput = Omit<
  Warranty,
  "id" | "endDate" | "isArchived" | "createdAt" | "updatedAt"
>;
```

```ts
// src/warranties/application/use-cases/update-warranty.use-case.ts
interface UpdateWarrantyInput {
  readonly id: string;
  readonly changes: Omit<WarrantyChanges, "updatedAt">;
}
```

```ts
// src/reminders/application/use-cases/schedule-warranty-reminders.use-case.ts
execute(warrantyId: string): Promise<readonly Reminder[]>;
```

```ts
// src/claims/application/use-cases/open-claim.use-case.ts
type OpenClaimInput = Omit<
  Claim,
  "id" | "status" | "openedAt" | "resolvedAt" | "resolution" | "updatedAt"
>;
```

```ts
// src/claims/application/use-cases/update-claim-status.use-case.ts
interface UpdateClaimStatusInput {
  readonly id: string;
  readonly changes: Omit<ClaimStatusUpdate, "updatedAt">;
}
```

Convenciones comunes:

| Operación                 | Resultado de `execute`                                   |
| ------------------------- | -------------------------------------------------------- | ------- |
| Crear                     | `Promise<Entity>` con la entidad construida y guardada.  |
| Actualizar o transicionar | `Promise<Entity>` con la entidad actualizada y guardada. |
| Eliminar                  | `Promise<void>`.                                         |
| Obtener por id            | `Promise<Entity                                          | null>`. |
| Listar                    | `Promise<readonly Entity[]>`.                            |
| Planificar recordatorios  | `Promise<readonly Reminder[]>` solo con los creados.     |

Las consultas por producto o garantía devuelven directamente el resultado del repositorio. No comprueban si el padre existe: un identificador sin coincidencias produce el array vacío que devuelva el puerto.

Las consultas no añaden ordenamiento, filtros ni paginación.

### Dependencias por caso de uso

| Caso de uso                        | Dependencias                                                                                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `CreateWarrantyUseCase`            | `WarrantyRepository`, `ProductRepository`, `Clock`, `IdGenerator`.                                              |
| `UpdateWarrantyUseCase`            | `WarrantyRepository`, `ProductRepository`, `ReminderRepository`, `Clock`.                                       |
| `DeleteWarrantyUseCase`            | `WarrantyRepository`, `ReminderRepository`, `ClaimRepository`, `AttachmentRepository`, `TransactionManager`.    |
| Consultas de garantías             | `WarrantyRepository`.                                                                                           |
| `ScheduleWarrantyRemindersUseCase` | `WarrantyRepository`, `ReminderRepository`, `SettingsRepository`, `Clock`, `IdGenerator`, `TransactionManager`. |
| `CancelReminderUseCase`            | `ReminderRepository`.                                                                                           |
| `MarkReminderAsSentUseCase`        | `ReminderRepository`.                                                                                           |
| `DeleteReminderUseCase`            | `ReminderRepository`.                                                                                           |
| Consultas de recordatorios         | `ReminderRepository`.                                                                                           |
| `OpenClaimUseCase`                 | `ClaimRepository`, `WarrantyRepository`, `SettingsRepository`, `Clock`, `IdGenerator`.                          |
| `UpdateClaimStatusUseCase`         | `ClaimRepository`, `Clock`.                                                                                     |
| `DeleteClaimUseCase`               | `ClaimRepository`, `AttachmentRepository`, `TransactionManager`.                                                |
| Consultas de reclamaciones         | `ClaimRepository`.                                                                                              |

Las clases declaran sus propiedades y las asignan en el constructor, siguiendo el estilo de los casos de uso de `products`.

### Reglas de garantías

`CreateWarrantyUseCase`:

1. Busca el producto por `productId` y lanza `NotFoundError` si no existe.
2. Genera `id` con `IdGenerator`.
3. Obtiene una única fecha con `Clock.today()` para `createdAt` y `updatedAt`.
4. Fija siempre `isArchived = false`; el llamador no puede crear garantías archivadas.
5. Construye la entidad con `createWarranty` usando `product.purchaseDate`.
6. Ejecuta `save` y devuelve la entidad.

`UpdateWarrantyUseCase`:

1. Busca la garantía por id y lanza `NotFoundError` si no existe.
2. Busca el producto por `warranty.productId` y lanza `NotFoundError` si no existe.
3. Aplica los cambios con `updateWarranty`, conserva `id`, `productId` y `createdAt`, y fija `updatedAt` con `Clock`.
4. Si `startDate` o `durationMonths` cambian respecto a la garantía existente, consulta `ReminderRepository.findByWarrantyId`.
5. Lanza `ConflictError` si existe al menos un recordatorio y no ejecuta `save`.
6. Guarda y devuelve la garantía actualizada cuando todas las comprobaciones terminan correctamente.
7. Un cambio que solo afecte a `isArchived` no consulta ni modifica recordatorios.

`DeleteWarrantyUseCase` ejecuta la comprobación de existencia y toda la cascada dentro de una única llamada a `TransactionManager.runInTransaction`.

Orden de operaciones:

1. Buscar la garantía por id.
2. Si no existe, terminar sin ejecutar consultas ni borrados adicionales.
3. Obtener y eliminar los adjuntos con dueño `('warranty', warrantyId)`.
4. Obtener y eliminar los recordatorios mediante `findByWarrantyId`.
5. Obtener las reclamaciones mediante `findByWarrantyId`.
6. Para cada reclamación, obtener y eliminar sus adjuntos con dueño `('claim', claimId)` y después eliminar la reclamación.
7. Eliminar la garantía al final.

La cascada elimina metadatos persistidos, no archivos físicos ni notificaciones externas.

### Reglas de recordatorios

`ScheduleWarrantyRemindersUseCase` ejecuta todo dentro de una única transacción:

1. Busca la garantía por id y lanza `NotFoundError` si no existe.
2. Obtiene la configuración mediante `SettingsRepository.get()`.
3. Si `notificationsEnabled` es `false`, devuelve `[]` sin crear ni guardar recordatorios.
4. Consulta `ReminderRepository.findByWarrantyId` y construye el conjunto de offsets existentes, sin distinguir entre `scheduled`, `sent` y `cancelled`.
5. Filtra `Settings.reminderOffsetsDays` eliminando únicamente los offsets que ya existen.
6. Conserva el orden y los duplicados restantes dentro de esa misma ejecución.
7. Construye el plan con `buildWarrantyRemindersPlan`, que además omite los offsets con `fireAt <= today`.
8. Genera un `id` por cada recordatorio nuevo con `IdGenerator`.
9. Obtiene una única fecha con `Clock.today()` para `createdAt` y para el cálculo de offsets pasados.
10. Construye cada entidad con `createReminder` y guarda secuencialmente cada recordatorio.
11. Devuelve exclusivamente los recordatorios creados en esta ejecución.

Restricciones:

- `notificationId` queda sin asignar.
- No modifica recordatorios existentes.
- Un error interrumpe la operación y llega al llamador sin fallback.
- Si el plan queda vacío, no se genera ningún identificador ni se ejecuta ningún `save`.

`CancelReminderUseCase` y `MarkReminderAsSentUseCase`:

1. Buscan el recordatorio por id.
2. Lanzan `NotFoundError` si no existe.
3. Aplican `cancelReminder` o `markReminderAsSent`.
4. Ejecutan `save` y devuelven la entidad resultante.
5. No añaden restricciones de transición: también permiten cancelar un recordatorio enviado o marcar como enviado uno cancelado.

`DeleteReminderUseCase`:

- Ejecuta directamente `ReminderRepository.delete(id)`.
- Es idempotente: terminar sin error cuando el identificador no existe.
- No cancela notificaciones externas.

### Reglas de reclamaciones

`OpenClaimUseCase`:

1. Busca la garantía por id y lanza `NotFoundError` si no existe.
2. Obtiene `SettingsRepository.get()` para leer `expiringThresholdDays`.
3. Genera `id` con `IdGenerator`.
4. Obtiene una única fecha con `Clock.today()` para `openedAt` y `updatedAt`.
5. Construye la entidad con `openClaim`.
6. Ejecuta `save` y devuelve la reclamación con `status = 'open'`.
7. Si la garantía está expirada en la fecha de apertura, el `DomainValidationError` de `openClaim` se propaga y no se ejecuta `save`.

`UpdateClaimStatusUseCase`:

1. Busca la reclamación por id y lanza `NotFoundError` si no existe.
2. Aplica `updateClaimStatus` con `updatedAt` obtenido de `Clock`.
3. Exige `resolvedAt` en la entrada cuando el estado destino sea `resolved` o `rejected`; el caso de uso no genera esa fecha.
4. Al pasar a `open` o `in_progress`, el dominio limpia `resolvedAt` y `resolution`.
5. Ejecuta `save` y devuelve la entidad actualizada.
6. No restringe transiciones: permite reabrir una reclamación resuelta o rechazada.

`DeleteClaimUseCase` ejecuta la comprobación de existencia y la cascada dentro de una única transacción:

1. Buscar la reclamación por id.
2. Si no existe, terminar sin más consultas ni borrados.
3. Obtener y eliminar los adjuntos con dueño `('claim', claimId)`.
4. Eliminar la reclamación al final.

### Pruebas

Cada implementación tendrá su suite reflejada:

```text
src/warranties/application/use-cases/create-warranty.use-case.ts
tests/warranties/application/use-cases/create-warranty.use-case.test.ts
```

Convenciones:

- Dobles de puertos tipados con los contratos existentes.
- Datos y helpers locales a cada suite; no crear una factoría global de mocks.
- No instanciar repositorios SQLite ni importar infraestructura.
- Cubrir el resultado esperado y las interacciones esenciales de cada caso de uso.
- Cubrir ausencia y conflicto cuando formen parte del contrato.
- Comprobar que los errores de factorías y puertos se propagan sin envolverlos.
- Comprobar que no se ejecuta `save` o `delete` cuando una regla impide continuar.
- No repetir toda la matriz de invariantes ya cubierta por las pruebas de entidades.
- En `CreateWarrantyUseCase`, cubrir éxito, producto ausente, `isArchived = false`, la única fecha para `createdAt`/`updatedAt` y errores de factoría.
- En `UpdateWarrantyUseCase`, cubrir actualización, producto ausente, conflicto por recordatorios, cambio permitido sin recordatorios, cambio de solo `isArchived` y ausencia de guardado en fallos.
- En `DeleteWarrantyUseCase`, verificar la cascada completa, el orden, el callback transaccional, el caso sin dependencias, la garantía ausente y la propagación de errores.
- En `ScheduleWarrantyRemindersUseCase`, cubrir éxito, notificaciones desactivadas, garantía ausente, offsets existentes en los tres estados, duplicados dentro de la misma ejecución, fechas pasadas, plan vacío, transacción, retorno exclusivo de nuevos recordatorios y propagación de errores.
- En `CancelReminderUseCase` y `MarkReminderAsSentUseCase`, cubrir éxito, ausencia, la transición desde cualquier estado y ausencia de guardado en fallos.
- En `OpenClaimUseCase`, cubrir éxito, garantía ausente, garantía expirada, fecha única de apertura/actualización y ausencia de guardado en fallos.
- En `UpdateClaimStatusUseCase`, cubrir cada estado destino, la exigencia de `resolvedAt`, la limpieza al reabrir y ausencia de guardado en fallos.
- En `DeleteClaimUseCase`, verificar la cascada de adjuntos, el orden, el callback transaccional, la reclamación ausente y la propagación de errores.

---

## Implementation plan

1. Crear `get-warranty-by-id.use-case.ts`, `list-warranties.use-case.ts` y `list-warranties-by-product.use-case.ts` con sus tres suites, cubriendo entidad, ausencia, listado y propagación de errores. Manual test: `npm test` finaliza con código `0`.
2. Crear `create-warranty.use-case.ts` y su suite, cubriendo producto existente, producto ausente, `isArchived = false`, fecha única y errores de factoría.
3. Crear `update-warranty.use-case.ts` y su suite, cubriendo actualización, validación del producto, conflicto por recordatorios, cambio sin recordatorios y cambio de solo `isArchived`.
4. Crear `delete-warranty.use-case.ts` y su suite con la cascada transaccional de adjuntos, recordatorios, reclamaciones y garantía. Manual test: `npm test` finaliza con código `0`.
5. Crear `get-reminder-by-id.use-case.ts`, `list-reminders.use-case.ts` y `list-reminders-by-warranty.use-case.ts` con sus tres suites.
6. Crear `schedule-warranty-reminders.use-case.ts` y su suite, cubriendo notificaciones desactivadas, offsets existentes, duplicados, fechas pasadas, transacción y retorno exclusivo de los nuevos.
7. Crear `cancel-reminder.use-case.ts`, `mark-reminder-as-sent.use-case.ts` y `delete-reminder.use-case.ts` con sus tres suites. Manual test: `npm test` finaliza con código `0`.
8. Crear `get-claim-by-id.use-case.ts`, `list-claims.use-case.ts` y `list-claims-by-warranty.use-case.ts` con sus tres suites.
9. Crear `open-claim.use-case.ts` y su suite, cubriendo éxito, garantía ausente, garantía expirada, umbral de configuración y fecha única.
10. Crear `update-claim-status.use-case.ts` y su suite, cubriendo los cuatro estados, la exigencia de `resolvedAt`, la reapertura y la ausencia de guardado en fallos.
11. Crear `delete-claim.use-case.ts` y su suite con la cascada transaccional de adjuntos y reclamación. Manual test: `npm test` ejecuta las 62 suites resultantes con código `0` y `npx.cmd tsc --noEmit` no añade errores nuevos.

---

## Acceptance criteria

- [x] Existen los 19 casos de uso en `src/<feature>/application/use-cases/` con los nombres exactos definidos.
- [x] Cada caso de uso es una clase con dependencias inyectadas por constructor y expone `execute`.
- [x] Los tipos de entrada y salida están junto a su caso de uso; no existen DTO ni archivos de dependencias adicionales.
- [x] Ningún caso de uso instancia un repositorio ni importa clases de `infrastructure/`, React o Expo.
- [x] Crear y actualizar devuelven la entidad guardada; eliminar devuelve `void`.
- [x] `getById` devuelve entidad o `null` y las listas devuelven arrays de solo lectura.
- [x] `CreateWarrantyUseCase` fija `isArchived = false` y genera `id`, `createdAt` y `updatedAt` mediante puertos.
- [x] `CreateWarrantyUseCase` utiliza la misma fecha para `createdAt` y `updatedAt`.
- [x] Crear una garantía con un producto ausente produce `NotFoundError` y no ejecuta `save`.
- [x] `UpdateWarrantyUseCase` lanza `NotFoundError` cuando la garantía o el producto no existen.
- [x] `UpdateWarrantyUseCase` conserva `id`, `productId` y `createdAt`, y fija `updatedAt` con `Clock`.
- [x] Un cambio real de `startDate` o `durationMonths` con recordatorios existentes produce `ConflictError` y no ejecuta `save`.
- [x] Un cambio real de `startDate` o `durationMonths` sin recordatorios termina correctamente.
- [x] Un cambio que solo afecta a `isArchived` no consulta ni modifica recordatorios.
- [x] `DeleteWarrantyUseCase` ejecuta toda su lectura y escritura dentro de `runInTransaction`.
- [x] La cascada elimina adjuntos de garantía, recordatorios, reclamaciones y adjuntos de cada reclamación antes de eliminar la garantía.
- [x] El borrado de una garantía inexistente no ejecuta consultas ni borrados adicionales.
- [x] Un error durante la cascada de garantía se propaga sin fallback ni borrados posteriores al punto de fallo.
- [x] `ScheduleWarrantyRemindersUseCase` lanza `NotFoundError` cuando la garantía no existe.
- [x] Con `notificationsEnabled = false`, `ScheduleWarrantyRemindersUseCase` devuelve `[]` sin crear ni guardar recordatorios.
- [x] La planificación omite offsets que ya existen en cualquier estado de recordatorio.
- [x] La planificación conserva el orden y los duplicados de `Settings.reminderOffsetsDays` dentro de una misma ejecución.
- [x] La planificación omite offsets cuyo `fireAt` sea anterior o igual a hoy.
- [x] La planificación devuelve exclusivamente los recordatorios creados en esa ejecución.
- [x] La planificación deja `notificationId` sin asignar.
- [x] La planificación ejecuta consultas y escrituras dentro de `runInTransaction`.
- [x] Un plan vacío no genera identificadores ni ejecuta `save`.
- [x] `CancelReminderUseCase` y `MarkReminderAsSentUseCase` lanzan `NotFoundError` cuando el recordatorio no existe.
- [x] Cancelar y marcar como enviado funcionan desde cualquier estado actual del recordatorio.
- [x] `DeleteReminderUseCase` es idempotente y no cancela notificaciones externas.
- [x] `OpenClaimUseCase` lanza `NotFoundError` cuando la garantía no existe.
- [x] `OpenClaimUseCase` utiliza `Settings.expiringThresholdDays` al validar la garantía.
- [x] `OpenClaimUseCase` utiliza la misma fecha para `openedAt` y `updatedAt`.
- [x] Abrir una reclamación sobre una garantía expirada propaga el `DomainValidationError` y no ejecuta `save`.
- [x] `UpdateClaimStatusUseCase` lanza `NotFoundError` cuando la reclamación no existe.
- [x] `UpdateClaimStatusUseCase` exige `resolvedAt` al pasar a `resolved` o `rejected`.
- [x] `UpdateClaimStatusUseCase` fija `updatedAt` con `Clock`.
- [x] Pasar a `open` o `in_progress` limpia `resolvedAt` y `resolution`.
- [x] `UpdateClaimStatusUseCase` permite reabrir reclamaciones finales.
- [x] `DeleteClaimUseCase` ejecuta toda su lectura y escritura dentro de `runInTransaction`.
- [x] El borrado de una reclamación elimina primero sus adjuntos y después la reclamación.
- [x] El borrado de una reclamación inexistente no ejecuta consultas ni borrados adicionales.
- [x] Las consultas por producto o garantía no añaden validación de padre, ordenamiento ni paginación.
- [x] Los errores de dominio y de puertos llegan al llamador sin wrappers.
- [x] Ningún borrado invoca operaciones sobre archivos físicos o notificaciones.
- [x] Existen las 19 suites nuevas bajo `tests/`, con rutas reflejadas desde `src/`.
- [x] Las pruebas unitarias no instancian repositorios SQLite ni ejecutan SQLite real.
- [x] Las pruebas comprueban que las operaciones inválidas no ejecutan escrituras.
- [x] `npm test` ejecuta las 62 suites resultantes (43 existentes y 19 nuevas) con código `0`.
- [x] `npx.cmd tsc --noEmit` no añade errores nuevos respecto al error preexistente documentado.
- [x] No se modifican entidades, value objects, contratos de repositorio, mappers, repositorios, migraciones ni pantallas.
- [x] No se añaden `index.ts`, `deleteBy*`, DTO separados, composition root ni configuración nueva.

---

## Decisions

- **Yes:** Limitar la spec a garantías, recordatorios y reclamaciones. Completa la vertical anunciada como SPEC 08 sin mezclar adjuntos ni configuración.
- **No:** Incluir adjuntos y configuración. Tendrán su propia vertical en SPEC 09.
- **Yes:** 19 casos de uso con una intención por archivo. Refleja las operaciones que el dominio realmente ofrece y evita un CRUD genérico.
- **No:** Un caso de uso para crear manualmente un recordatorio individual. La planificación por garantía cubre la única vía de creación prevista por el dominio.
- **Yes:** `application/use-cases` en singular. Mantiene la convención establecida en SPEC 07 y en Clean Architecture.
- **Yes:** Clases con `execute` y dependencias por constructor. Facilita la inyección de puertos y el uso de dobles sin instanciar infraestructura.
- **Yes:** Tipos de entrada y salida junto a cada caso de uso. Evita archivos DTO sin responsabilidad independiente.
- **Yes:** Reutilizar `Clock`, `IdGenerator`, `TransactionManager` y los errores de aplicación de SPEC 07. Los puertos necesarios ya existen y cumplen el mismo papel.
- **No:** Crear puertos o errores nuevos. Ninguna regla de esta spec los necesita.
- **Yes:** Validar el producto desde los casos de uso de garantía. Produce errores significativos antes de llegar a SQLite y aporta la fecha de compra que exige `createWarranty`.
- **No:** Delegar la validación a la clave foránea. La aplicación no debe depender de un error técnico para distinguir un producto ausente.
- **Yes:** Toda garantía nueva nace con `isArchived = false`. El archivado es una acción posterior explícita, no un dato controlable en la creación.
- **No:** Aceptar `isArchived` en `CreateWarrantyInput`. Evita crear garantías directamente archivadas sin una decisión visible del usuario.
- **Yes:** Rechazar cambios de `startDate` o `durationMonths` cuando existan recordatorios. Cambiar `endDate` invalidaría o desincronizaría los `fireAt` programados.
- **No:** Permitir el cambio y reprogramar automáticamente. Añadiría una cascada de escrituras y una decisión de negocio que el usuario no pidió.
- **No:** Permitir el cambio y confiar en el recálculo de rehidratación. Dejaría la columna derivada y las futuras notificaciones desactualizadas.
- **Yes:** Archivar sin tocar recordatorios. El archivado solo actualiza la garantía; cancelar recordatorios sigue siendo una intención independiente.
- **Yes:** Cascada de garantía dentro de `TransactionManager`. La operación debe poder ejecutarse como una unidad atómica sin acoplar application a SQLite.
- **Yes:** Cascada de reclamación dentro de `TransactionManager`. Aunque solo borra adjuntos y la reclamación, mantiene la misma garantía de atomicidad.
- **No:** Cascadas sin transacción. Un fallo intermedio podría dejar dependencias parciales.
- **Yes:** Utilizar borrados individuales y consultas por relación existentes. No requiere ampliar contratos ni añadir `deleteBy*`.
- **Yes:** Limitar las cascadas a metadatos persistidos. Los archivos físicos y las notificaciones requieren puertos propios y no pueden hacer rollback con la transacción de datos.
- **No:** Añadir `FileStorage` o `NotificationScheduler` a esta spec. Introduciría efectos externos fuera del alcance solicitado.
- **Yes:** Planificar recordatorios como caso de uso independiente. Separa la creación de la garantía de la generación de sus avisos.
- **No:** Integrar la planificación en `CreateWarrantyUseCase`. Añadiría dependencias y escrituras múltiples a una operación que el dominio modela por separado.
- **Yes:** Leer `Settings` en la planificación. Los offsets pertenecen a la configuración del usuario, no a la garantía.
- **Yes:** Devolver `[]` con notificaciones desactivadas. Respeta la preferencia del usuario y evita persistir avisos que no se lanzarán.
- **No:** Crear metadatos igualmente. Generaría recordatorios que no cumplirán su propósito mientras las notificaciones estén apagadas.
- **No:** Lanzar `ConflictError` con notificaciones desactivadas. Desactivar notificaciones es un estado válido, no un conflicto.
- **Yes:** Omitir offsets existentes en cualquier estado. Evita duplicar avisos para una misma garantía y conserva el historial de enviados y cancelados.
- **No:** Replanificar automáticamente offsets enviados o cancelados. Requiere una decisión explícita del usuario y una vía de reintento que esta spec no define.
- **Yes:** Conservar duplicados dentro de una misma ejecución. Respeta la semántica actual de `Settings` y `buildWarrantyRemindersPlan`, que no imponen unicidad.
- **No:** Deduplicar en application. Añadiría una regla de negocio que el dominio no declara.
- **Yes:** Usar `buildWarrantyRemindersPlan`. Reutiliza la exclusión de fechas pasadas y la validación de offsets ya probadas en dominio.
- **Yes:** Planificación dentro de una transacción. Un fallo intermedio no debe dejar una parte del plan creada.
- **Yes:** Dejar `notificationId` sin asignar. La programación real de notificaciones pertenece a una spec futura.
- **Yes:** Cancelar y marcar enviado mediante las funciones de dominio. Reutiliza las transiciones existentes sin duplicar invariantes.
- **No:** Restringir transiciones de recordatorio o reclamación. El dominio actual no declara una máquina de estados más estricta; imponerla aquí sería una decisión de negocio encubierta.
- **Yes:** Exigir `resolvedAt` en la entrada al cerrar una reclamación. Respeta el contrato actual de `updateClaimStatus`.
- **No:** Generar `resolvedAt` con `Clock`. La fecha de resolución es un dato del negocio, no un dato del sistema.
- **Yes:** Leer `Settings.expiringThresholdDays` al abrir una reclamación. `openClaim` lo necesita para evaluar el estado de la garantía.
- **Yes:** Pruebas unitarias con dobles de puertos y Jest ya configurado. Aíslan application de infraestructura sin modificar el harness existente.
- **No:** SQLite real en estas suites. La integración y el rollback real requieren una entrega de infraestructura específica.

---

## Risks

| Risk                                                                                               | Mitigation                                                                                                                           |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Los recordatorios se persisten como `scheduled` sin existir todavía una notificación real          | Declarar `NotificationScheduler` y la asignación de `notificationId` fuera de alcance; conectarlos en la vertical de notificaciones. |
| Cancelar o eliminar recordatorios no cancela notificaciones externas                               | Documentar el efecto pendiente y tratarlo junto con `NotificationScheduler`, nunca desde SQLite.                                     |
| Las cascadas eliminan metadatos de adjuntos pero no sus archivos físicos                           | Mantener la gestión de archivos fuera de SQLite y asignarla a una futura abstracción de almacenamiento.                              |
| `TransactionManager` todavía no tiene adaptador concreto                                           | Mantener el puerto pequeño y exigir en la futura integración que los repositorios participen en la misma transacción SQLite.         |
| Las pruebas con dobles no demuestran rollback ni aislamiento real                                  | Verificar callbacks, órdenes y propagación de errores aquí; añadir integración cuando exista el adaptador transaccional.             |
| Un cambio de `startDate` o `durationMonths` queda bloqueado mientras exista cualquier recordatorio | Permitir el cambio tras eliminar o cancelar los recordatorios; una replanificación explícita puede definirse en una spec futura.     |
| Los duplicados dentro de una misma planificación pueden crear avisos repetidos                     | Respetar la semántica actual del dominio; si se decide unicidad, debe hacerse como regla de negocio explícita en otra spec.          |

---

## What is **not** in this spec

- Casos de uso de adjuntos y configuración.
- `NotificationScheduler` y notificaciones reales.
- Asignación de `notificationId`.
- Gestión de archivos físicos.
- Composition root o integración con UI.
- Creación manual de recordatorios individuales.
- Replanificación automática de recordatorios.
- Modificación de `offsetDays` o `warrantyId` de un recordatorio existente.
- Restricciones adicionales a las transiciones de estado.
- Cambios en dominio, contratos, mappers, repositorios o migraciones.
- Métodos `deleteBy*`, ordenamiento, filtros, búsqueda o paginación.
- Pruebas con SQLite real o pruebas E2E.
- Barrel exports y cambios de configuración.
- Corrección del error preexistente de `app-tabs.web.tsx`.

Each one of those, if it lands, goes in its own spec.
