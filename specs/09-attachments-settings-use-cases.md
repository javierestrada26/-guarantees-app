# SPEC 09 — Casos de uso de adjuntos y configuración

> **Status:** Implementado
> **Depends on:** SPEC 08
> **Date:** 2026-12-07
> **Objective:** Implementar y probar los ocho casos de uso de adjuntos y configuración, incluyendo validación de dueños polimórficos y actualización del singleton sin efectos laterales.

---

## Scope

**In:**

- Implementar una clase por intención, con dependencias inyectadas por constructor y un método `execute`.
- Definir los tipos de entrada y salida en el mismo archivo de cada caso de uso; no crear DTO ni archivos de dependencias separados.
- Crear seis casos de uso en `src/attachments/application/use-cases/`:
  - `create-attachment.use-case.ts`.
  - `update-attachment.use-case.ts`.
  - `delete-attachment.use-case.ts`.
  - `get-attachment-by-id.use-case.ts`.
  - `list-attachments.use-case.ts`.
  - `list-attachments-by-owner.use-case.ts`.
- Crear dos casos de uso en `src/settings/application/use-cases/`:
  - `get-settings.use-case.ts`.
  - `update-settings.use-case.ts`.
- Reutilizar los puertos y errores compartidos creados en SPEC 07:
  - `Clock` en `src/shared/domain/services/clock.ts`.
  - `IdGenerator` en `src/shared/domain/services/id-generator.ts`.
  - `NotFoundError` en `src/shared/application/errors/application.errors.ts`.
- Reutilizar los contratos de repositorio existentes:
  - `AttachmentRepository`.
  - `ProductRepository`, `WarrantyRepository` y `ClaimRepository` para validar al dueño.
  - `SettingsRepository`.
- Construir y revalidar adjuntos mediante `createAttachment`.
- Validar la existencia del dueño al crear y actualizar adjuntos:
  - `product` mediante `ProductRepository`.
  - `warranty` mediante `WarrantyRepository`.
  - `claim` mediante `ClaimRepository`.
- Permitir actualizar todos los campos del adjunto excepto `id` y `createdAt`, incluido su dueño.
- Mantener el borrado de adjuntos idempotente y limitado a sus metadatos persistidos.
- Actualizar configuración mediante `updateSettings`.
- No modificar recordatorios existentes cuando cambie la configuración.
- Añadir ocho suites unitarias bajo `tests/`, reflejando la ruta de cada caso de uso desde `src/`.
- Utilizar dobles de los puertos; no ejecutar SQLite nativo real en Jest.

**Out of scope (for future specs):**

- Copiar, mover, abrir o eliminar archivos físicos de adjuntos.
- Crear `FileStorage` o cualquier adaptador de almacenamiento físico.
- Crear, cancelar, reprogramar o eliminar recordatorios desde `UpdateSettingsUseCase`.
- `ResetSettingsUseCase`.
- `TransactionManager` y nuevas transacciones para estas operaciones.
- Composition root, proveedores de dependencias o conexión con los repositorios SQLite.
- Pantallas, hooks, controladores, componentes o cambios en `src/app/`.
- Modificar entidades, value objects, errores de dominio, contratos de repositorio, mappers, repositorios o migraciones.
- Añadir métodos `deleteBy*`, claves foráneas nuevas, triggers o migraciones.
- Filtros genéricos, búsqueda, ordenamiento y paginación.
- Pruebas de integración con SQLite real, pruebas en dispositivo o pruebas E2E.
- Barrel exports (`index.ts`).
- Cambiar la configuración de Jest o de cobertura.
- Corregir el error preexistente de `app-tabs.web.tsx`.

---

## Data model

Esta spec no introduce ni modifica entidades de dominio. Reutiliza las entidades, factorías y contratos de SPEC 01 y SPEC 03, y los puertos compartidos de SPEC 07.

### Entradas y salidas

```ts
// src/attachments/application/use-cases/create-attachment.use-case.ts
type CreateAttachmentInput = Omit<Attachment, "id" | "createdAt">;
```

```ts
// src/attachments/application/use-cases/update-attachment.use-case.ts
interface UpdateAttachmentInput {
  readonly id: string;
  readonly changes: Partial<Omit<Attachment, "id" | "createdAt">>;
}
```

En `UpdateAttachmentInput`, un campo omitido o con valor `undefined` conserva el valor existente.

```ts
// src/attachments/application/use-cases/list-attachments-by-owner.use-case.ts
execute(
  ownerType: AttachmentOwner,
  ownerId: string,
): Promise<readonly Attachment[]>;
```

```ts
// src/settings/application/use-cases/get-settings.use-case.ts
execute(): Promise<Settings>;
```

```ts
// src/settings/application/use-cases/update-settings.use-case.ts
execute(changes: SettingsChanges): Promise<Settings>;
```

Convenciones comunes:

| Operación      | Resultado de `execute`                                    |
| -------------- | --------------------------------------------------------- |
| Crear          | `Promise<Attachment>` con la entidad guardada.            |
| Actualizar     | `Promise<Attachment \| Settings>` actualizada y guardada. |
| Eliminar       | `Promise<void>`.                                          |
| Obtener por id | `Promise<Attachment \| null>`.                            |
| Listar         | `Promise<readonly Attachment[]>`.                         |
| Configuración  | `Promise<Settings>` en ambos casos de uso.                |

Las consultas por dueño devuelven directamente el resultado del repositorio. No comprueban si el padre existe: un identificador sin coincidencias produce el array vacío que devuelva el puerto.

Las consultas no añaden ordenamiento, filtros ni paginación.

### Dependencias por caso de uso

| Caso de uso               | Dependencias                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `CreateAttachmentUseCase` | `AttachmentRepository`, `ProductRepository`, `WarrantyRepository`, `ClaimRepository`, `Clock`, `IdGenerator`. |
| `UpdateAttachmentUseCase` | `AttachmentRepository`, `ProductRepository`, `WarrantyRepository`, `ClaimRepository`.                         |
| `DeleteAttachmentUseCase` | `AttachmentRepository`.                                                                                       |
| Consultas de adjuntos     | `AttachmentRepository`.                                                                                       |
| `GetSettingsUseCase`      | `SettingsRepository`.                                                                                         |
| `UpdateSettingsUseCase`   | `SettingsRepository`.                                                                                         |

Las clases declaran sus propiedades y las asignan en el constructor, siguiendo el estilo de los casos de uso de `products`.

### Reglas de adjuntos

`CreateAttachmentUseCase`:

1. Obtiene una única fecha con `Clock.today()` para `createdAt`.
2. Genera `id` con `IdGenerator`.
3. Construye y valida el adjunto con `createAttachment`.
4. Valida la existencia del dueño usando los valores de la entidad construida.
5. Lanza `NotFoundError` con entidad `Product`, `Warranty` o `Claim` cuando el dueño no existe.
6. Ejecuta `save` y devuelve la entidad.
7. Un `DomainValidationError` de `createAttachment` se propaga sin envolver, antes de consultar el dueño, y en ese caso no se ejecuta `save`.

`UpdateAttachmentUseCase`:

1. Busca el adjunto por id y lanza `NotFoundError` si no existe.
2. Combina los cambios con la entidad existente; los campos omitidos o con valor `undefined` conservan su valor actual.
3. Conserva `id` y `createdAt`.
4. Revalida la entidad completa con `createAttachment`.
5. Valida siempre la existencia del dueño resultante, aunque sus identificadores no hayan cambiado.
6. Ejecuta `save` y devuelve el adjunto actualizado cuando todas las comprobaciones terminan correctamente.
7. No ejecuta `save` cuando el adjunto o el dueño no existen, o cuando la revalidación falla.

`DeleteAttachmentUseCase`:

- Ejecuta directamente `AttachmentRepository.delete(id)`.
- No realiza una consulta previa de existencia.
- Termina sin error cuando el identificador no existe (idempotencia).
- Elimina únicamente los metadatos persistidos: no actúa sobre `fileUri` ni sobre ningún archivo físico.

Las consultas de adjuntos devuelven directamente el resultado del repositorio. `ListAttachmentsByOwnerUseCase` no comprueba si el dueño existe.

### Reglas de configuración

`GetSettingsUseCase` devuelve directamente `SettingsRepository.get()`, incluido el fallback a `DEFAULT_SETTINGS` proporcionado por el repositorio cuando aún no existe configuración persistida.

`UpdateSettingsUseCase`:

1. Obtiene la configuración actual mediante `SettingsRepository.get()`.
2. Aplica los cambios con `updateSettings`.
3. Ejecuta `save` y devuelve la configuración actualizada.
4. Los `DomainValidationError` de `updateSettings` y los errores de los puertos se propagan sin envolver.
5. No ejecuta `save` cuando la validación falla.
6. No interactúa con `ReminderRepository` ni modifica recordatorios existentes: los nuevos valores de `notificationsEnabled`, `reminderOffsetsDays` y `expiringThresholdDays` aplican a operaciones futuras.

### Pruebas

Cada implementación tendrá su suite reflejada:

```text
src/attachments/application/use-cases/create-attachment.use-case.ts
tests/attachments/application/use-cases/create-attachment.use-case.test.ts
```

Convenciones:

- Dobles de puertos tipados con los contratos existentes.
- Datos y helpers locales a cada suite; no crear una factoría global de mocks.
- No instanciar repositorios SQLite ni importar infraestructura.
- Cubrir el resultado esperado y las interacciones esenciales de cada caso de uso.
- Cubrir ausencia cuando forme parte del contrato.
- Comprobar que los errores de factorías y puertos se propagan sin envolverlos.
- Comprobar que no se ejecuta `save` o `delete` cuando una regla impide continuar.
- No repetir toda la matriz de invariantes ya cubierta por las pruebas de entidades.
- En `CreateAttachmentUseCase`, cubrir éxito para los tres tipos de dueño, dueño ausente, generación de identidad y fecha, errores de factoría y ausencia de guardado en fallos.
- En `UpdateAttachmentUseCase`, cubrir actualización, cambios parciales con `undefined`, cambio de dueño, conservación de `id` y `createdAt`, adjunto ausente, dueño ausente y ausencia de guardado en fallos.
- En `DeleteAttachmentUseCase`, verificar el borrado directo, la idempotencia y la propagación de errores.
- En `GetSettingsUseCase`, cubrir la configuración devuelta por el puerto y la propagación de errores de lectura.
- En `UpdateSettingsUseCase`, cubrir actualización, validación fallida sin guardado, propagación de errores y ausencia de efectos sobre otros puertos.

---

## Implementation plan

1. Crear `get-attachment-by-id.use-case.ts`, `list-attachments.use-case.ts` y `list-attachments-by-owner.use-case.ts` con sus tres suites, cubriendo entidad, ausencia, listado y propagación de errores. Manual test: `npm test` finaliza con código `0`.
2. Crear `create-attachment.use-case.ts` y su suite, cubriendo los tres dueños, dueño ausente, generación de identidad y fecha, errores de factoría y ausencia de guardado en fallos.
3. Crear `update-attachment.use-case.ts` y su suite, cubriendo actualización, cambios parciales, cambio de dueño, conservación de campos, ausencias y ausencia de guardado en fallos.
4. Crear `delete-attachment.use-case.ts` y su suite, verificando el borrado directo, la idempotencia y la propagación de errores. Manual test: `npm test` finaliza con código `0`.
5. Crear `get-settings.use-case.ts` y su suite, cubriendo la configuración persistida, el fallback del puerto y la propagación de errores.
6. Crear `update-settings.use-case.ts` y su suite, cubriendo actualizaciones parciales, validación fallida sin guardado y ausencia de efectos sobre recordatorios. Manual test: `npm test` ejecuta las 70 suites resultantes con código `0` y `npx.cmd tsc --noEmit` no añade errores nuevos.

---

## Acceptance criteria

- [x] Existen los ocho casos de uso en `src/<feature>/application/use-cases/` con los nombres exactos definidos.
- [x] Cada caso de uso es una clase con dependencias inyectadas por constructor y expone `execute`.
- [x] Los tipos de entrada y salida están junto a su caso de uso; no existen DTO ni archivos de dependencias adicionales.
- [x] Ningún caso de uso instancia un repositorio ni importa clases de `infrastructure/`, React o Expo.
- [x] `CreateAttachmentUseCase` genera `id` y `createdAt` mediante puertos y utiliza una única fecha.
- [x] `CreateAttachmentUseCase` construye el adjunto con `createAttachment`.
- [x] Crear y actualizar adjuntos validan la existencia del dueño resultante.
- [x] Un dueño ausente produce `NotFoundError` con la entidad correspondiente y no ejecuta `save`.
- [x] Actualizar un adjunto inexistente produce `NotFoundError` y no ejecuta `save`.
- [x] La actualización conserva `id` y `createdAt`.
- [x] La actualización permite cambiar metadatos, tipo y dueño del adjunto.
- [x] Los campos omitidos o con valor `undefined` conservan sus valores anteriores.
- [x] `DeleteAttachmentUseCase` ejecuta directamente `delete(id)` sin consulta previa y es idempotente.
- [x] Ningún caso de uso actúa sobre archivos físicos ni sobre notificaciones.
- [x] `GetAttachmentByIdUseCase` devuelve entidad o `null`.
- [x] Las consultas múltiples no añaden validación de padre, ordenamiento ni paginación.
- [x] `GetSettingsUseCase` devuelve directamente el resultado de `SettingsRepository.get()`.
- [x] `UpdateSettingsUseCase` aplica los cambios con `updateSettings`, guarda y devuelve el resultado.
- [x] Una configuración inválida no se guarda.
- [x] Actualizar configuración no consulta ni modifica recordatorios.
- [x] Los errores de dominio y de puertos llegan al llamador sin wrappers.
- [x] Existen las ocho suites nuevas bajo `tests/`, con rutas reflejadas desde `src/`.
- [x] Las pruebas unitarias no instancian repositorios SQLite ni ejecutan SQLite real.
- [x] Las pruebas comprueban que las operaciones inválidas no ejecutan escrituras.
- [x] `npm test` ejecuta las 70 suites resultantes (62 existentes y 8 nuevas) con código `0`.
- [x] `npx.cmd tsc --noEmit` no añade errores nuevos respecto al error preexistente documentado.
- [x] No se modifica ningún archivo fuera de los ocho casos de uso y sus ocho suites.

---

## Decisions

- **Yes:** Ocho casos de uso con una intención por archivo. Mantiene la estructura de SPEC 07 y SPEC 08 y evita un CRUD genérico.
- **No:** Unificar las consultas de adjuntos mediante parámetros opcionales. Ocultaría intenciones que el puerto ya expone como operaciones concretas.
- **Yes:** `application/use-cases` en singular. Conserva la convención establecida en las specs anteriores.
- **Yes:** Clases con `execute` y dependencias por constructor. Facilita la inyección de puertos y el uso de dobles sin instanciar infraestructura.
- **Yes:** Tipos de entrada y salida junto a cada caso de uso. Evita archivos DTO sin responsabilidad independiente.
- **Yes:** Actualización completa del adjunto excepto `id` y `createdAt`, incluido el dueño. El contrato actual ya permite corregir metadatos y reasignar el dueño mediante el upsert existente.
- **No:** Dueño inmutable en la actualización. El dominio no declara esa invariante y el repositorio ya soporta el cambio.
- **Yes:** Validar la existencia del dueño desde los casos de uso. Produce errores significativos antes de llegar a SQLite y evita adjuntos huérfanos sin introducir claves foráneas polimórficas.
- **No:** Delegar la validación a claves foráneas. La asociación polimórfica apunta a tres tablas diferentes y la aplicación no debe depender de errores técnicos.
- **No:** Validar el dueño en las consultas. Una consulta sin coincidencias devuelve el array del repositorio, como en las consultas por categoría, tienda, producto, garantía o reclamación.
- **Yes:** Borrado directo e idempotente. No existen dependencias del adjunto que exijan una lectura previa ni una cascada.
- **No:** Exigir existencia en el borrado. Contrasta con la idempotencia ya establecida por `ReminderRepository` y `AttachmentRepository.delete`.
- **Yes:** Limitar el borrado a metadatos persistidos. La gestión física de archivos requiere un puerto propio y no puede compartir la garantía de atomicidad de los datos.
- **No:** Añadir `FileStorage` a esta spec. Introduciría un efecto externo fuera del alcance solicitado.
- **Yes:** `GetSettings` y `UpdateSettings`. Cubren exactamente el contrato singleton existente.
- **No:** CRUD completo ni reset explícito. El singleton no necesita identificador, listado o borrado.
- **Yes:** Cambios de configuración sin efectos laterales. Los nuevos valores aplican a operaciones futuras y el historial de recordatorios se conserva.
- **No:** Reprogramar o cancelar recordatorios al cambiar la configuración. Sería una funcionalidad independiente con reglas transaccionales adicionales.
- **No:** `TransactionManager` en estas operaciones. Ninguna realiza escrituras múltiples; las validaciones referenciales siguen el mismo patrón no transaccional de los comandos de catálogo.
- **Yes:** Pruebas unitarias con dobles de puertos y Jest ya configurado. Aíslan application de infraestructura sin modificar el harness existente.
- **No:** SQLite real en estas suites. La integración y el rollback real requieren una entrega de infraestructura específica.

---

## Risks

| Risk                                                                     | Mitigation                                                                                                                                    |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| El dueño puede eliminarse entre su validación y el guardado del adjunto  | Mantener la misma estrategia no transaccional de los comandos de catálogo y documentar el riesgo hasta disponer de integración transaccional. |
| Eliminar los metadatos deja el archivo físico sin limpiar                | Mantener la gestión de archivos fuera de SQLite y asignarla a una futura abstracción `FileStorage`.                                           |
| Cambiar los offsets o el umbral no modifica recordatorios ya persistidos | Definir explícitamente que la configuración afecta a operaciones futuras; una replanificación explícita puede definirse en otra spec.         |
| Reasignar un adjunto permite moverlo entre agregados                     | Revalidar siempre el nuevo dueño y conservar la operación como una decisión explícita del llamador.                                           |

---

## What is **not** in this spec

- Gestión de archivos físicos o `FileStorage`.
- Reset de configuración.
- Reprogramación, cancelación o borrado de recordatorios.
- Composition root o integración con UI.
- Cambios en dominio, contratos, mappers, repositorios o migraciones.
- Nuevas transacciones o métodos `deleteBy*`.
- Filtros, búsqueda, ordenamiento o paginación.
- Pruebas con SQLite real o E2E.
- Barrel exports y cambios de configuración.
- Corrección del error preexistente de `app-tabs.web.tsx`.

Each one of those, if it lands, goes in its own spec.
