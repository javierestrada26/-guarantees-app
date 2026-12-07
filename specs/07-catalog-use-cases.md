# SPEC 07 — Casos de uso de catálogo

> **Status:** Aprobado
> **Depends on:** SPEC 06
> **Date:** 2026-12-06
> **Objective:** Implementar y probar los 17 casos de uso de categorías, tiendas y productos, incluyendo validación referencial, protección de categorías del sistema y borrado transaccional del agregado de producto.

---

## Scope

**In:**

- Crear los puertos compartidos necesarios para que los casos de uso generen identidad, obtengan la fecha del sistema y coordinen atomicidad:
  - `Clock` en `src/shared/domain/services/clock.ts`.
  - `IdGenerator` en `src/shared/domain/services/id-generator.ts`.
  - `TransactionManager` en `src/shared/application/ports/transaction-manager.ts`.
- Crear `ApplicationError`, `NotFoundError` y `ConflictError` en `src/shared/application/errors/application.errors.ts`.
- Implementar una clase por intención, con dependencias inyectadas por constructor y un método `execute`.
- Definir los tipos de entrada y salida en el mismo archivo de cada caso de uso; no crear DTO ni archivos de dependencias separados.
- Crear cinco casos de uso en `src/categories/application/use-cases/`:
  - `create-category.use-case.ts`.
  - `update-category.use-case.ts`.
  - `delete-category.use-case.ts`.
  - `get-category-by-id.use-case.ts`.
  - `list-categories.use-case.ts`.
- Crear cinco casos de uso en `src/stores/application/use-cases/`:
  - `create-store.use-case.ts`.
  - `update-store.use-case.ts`.
  - `delete-store.use-case.ts`.
  - `get-store-by-id.use-case.ts`.
  - `list-stores.use-case.ts`.
- Crear siete casos de uso en `src/products/application/use-cases/`:
  - `create-product.use-case.ts`.
  - `update-product.use-case.ts`.
  - `delete-product.use-case.ts`.
  - `get-product-by-id.use-case.ts`.
  - `list-products.use-case.ts`.
  - `list-products-by-category.use-case.ts`.
  - `list-products-by-store.use-case.ts`.
- Mantener las categorías del sistema como recursos de solo lectura desde la capa de aplicación.
- Validar la existencia de categoría y tienda al crear o actualizar productos.
- Rechazar el borrado de categorías y tiendas que tengan productos asociados.
- Rechazar cambios de `Product.purchaseDate` que invaliden la fecha de inicio de alguna garantía existente.
- Orquestar el borrado completo del agregado de producto mediante `TransactionManager` y los contratos de repositorio existentes.
- Añadir 17 suites unitarias bajo `tests/`, reflejando la ruta de cada caso de uso desde `src/`.
- Utilizar dobles de los puertos; no ejecutar SQLite nativo real en Jest.
- Verificar resultados, interacciones esenciales, errores y ausencia de escrituras cuando una operación deba fallar.

**Out of scope (for future specs):**

- Casos de uso propios de garantías, recordatorios y reclamaciones (SPEC 08).
- Casos de uso propios de adjuntos y configuración (SPEC 09).
- Implementaciones concretas de `Clock`, `IdGenerator` o `TransactionManager`.
- Composition root, proveedores de dependencias o conexión con los repositorios SQLite.
- Pantallas, hooks, controladores, componentes o cambios en `src/app/`.
- Copiar, mover, abrir o borrar archivos físicos.
- Cancelar notificaciones o integrar `NotificationScheduler`.
- Modificar entidades, value objects, errores de dominio o contratos de repositorio existentes.
- Añadir métodos `deleteBy*`, claves foráneas nuevas, triggers o migraciones.
- Filtros genéricos, búsqueda, ordenamiento y paginación.
- Pruebas de integración con SQLite real, pruebas en dispositivo o pruebas E2E.
- Barrel exports (`index.ts`).
- Cambiar la configuración de Jest o de cobertura.
- Corregir el error preexistente de `app-tabs.web.tsx`.

---

## Data model

Esta spec no introduce ni modifica entidades de dominio. Reutiliza las entidades, factorías y contratos de SPEC 01 y SPEC 03.

### Puertos compartidos

```ts
// src/shared/domain/services/clock.ts
export interface Clock {
  today(): IsoDate;
}
```

```ts
// src/shared/domain/services/id-generator.ts
export interface IdGenerator {
  generate(): string;
}
```

```ts
// src/shared/application/ports/transaction-manager.ts
export interface TransactionManager {
  runInTransaction<T>(operation: () => Promise<T>): Promise<T>;
}
```

`Clock` e `IdGenerator` pertenecen a `shared/domain/services`, siguiendo la denominación de servicios de dominio de SPEC 01 y SPEC 03.

`TransactionManager` pertenece a `shared/application/ports` porque expresa atomicidad de una operación de aplicación, no una invariante de una entidad.

Ninguno de los tres puertos importa Expo, React Native, SQLite ni clases concretas de infraestructura.

### Errores de aplicación

```ts
// src/shared/application/errors/application.errors.ts
export class ApplicationError extends Error {
  // Conserva el nombre y el prototipo de la subclase.
}

export class NotFoundError extends ApplicationError {
  readonly entity: string;
  readonly id: string;
}

export class ConflictError extends ApplicationError {
  // Representa una operación incompatible con el estado actual.
}
```

Convenciones:

- `NotFoundError` identifica la entidad y el identificador ausente mediante `entity` e `id`.
- `ConflictError` se utiliza para categorías del sistema modificables solo por semillas, entidades en uso y fechas de compra incompatibles con garantías existentes.
- Los errores de dominio producidos por las factorías se propagan sin envolverlos.
- Los errores de los repositorios y de `TransactionManager` se propagan sin envolverlos.
- No se convierten ausencias o conflictos en `DomainValidationError`.

### Entradas y salidas

Las operaciones de creación excluyen los datos controlados por el sistema:

```ts
type CreateCategoryInput = Omit<Category, "id" | "isSystem" | "createdAt">;
type CreateStoreInput = Omit<Store, "id" | "createdAt">;
type CreateProductInput = Omit<Product, "id" | "createdAt" | "updatedAt">;
```

Las actualizaciones reciben un identificador y cambios parciales:

```ts
interface UpdateCategoryInput {
  readonly id: string;
  readonly changes: Partial<
    Pick<Category, "name" | "icon" | "color" | "defaultWarrantyMonths">
  >;
}

interface UpdateStoreInput {
  readonly id: string;
  readonly changes: StoreChanges;
}

interface UpdateProductInput {
  readonly id: string;
  readonly changes: Omit<ProductChanges, "updatedAt">;
}
```

Convenciones comunes:

| Operación      | Resultado de `execute`                                   |
| -------------- | -------------------------------------------------------- | ------- |
| Crear          | `Promise<Entity>` con la entidad construida y guardada.  |
| Actualizar     | `Promise<Entity>` con la entidad actualizada y guardada. |
| Eliminar       | `Promise<void>`.                                         |
| Obtener por id | `Promise<Entity                                          | null>`. |
| Listar         | `Promise<readonly Entity[]>`.                            |

Las consultas por categoría o tienda devuelven directamente el resultado del repositorio. No comprueban si el padre existe: un identificador sin coincidencias produce el array vacío que devuelva el puerto.

Las consultas no añaden ordenamiento, filtros ni paginación.

### Dependencias por caso de uso

| Caso de uso             | Dependencias                                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `CreateCategoryUseCase` | `CategoryRepository`, `Clock`, `IdGenerator`.                                                                                     |
| `UpdateCategoryUseCase` | `CategoryRepository`.                                                                                                             |
| `DeleteCategoryUseCase` | `CategoryRepository`, `ProductRepository`.                                                                                        |
| Consultas de categorías | `CategoryRepository`.                                                                                                             |
| `CreateStoreUseCase`    | `StoreRepository`, `Clock`, `IdGenerator`.                                                                                        |
| `UpdateStoreUseCase`    | `StoreRepository`.                                                                                                                |
| `DeleteStoreUseCase`    | `StoreRepository`, `ProductRepository`.                                                                                           |
| Consultas de tiendas    | `StoreRepository`.                                                                                                                |
| `CreateProductUseCase`  | `ProductRepository`, `CategoryRepository`, `StoreRepository`, `Clock`, `IdGenerator`.                                             |
| `UpdateProductUseCase`  | `ProductRepository`, `CategoryRepository`, `StoreRepository`, `WarrantyRepository`, `Clock`.                                      |
| `DeleteProductUseCase`  | `ProductRepository`, `WarrantyRepository`, `ReminderRepository`, `ClaimRepository`, `AttachmentRepository`, `TransactionManager`. |
| Consultas de productos  | `ProductRepository`.                                                                                                              |

Las clases declaran sus propiedades y las asignan en el constructor, siguiendo el estilo de los repositorios existentes.

### Reglas de categorías

`CreateCategoryUseCase`:

1. Genera `id` con `IdGenerator` y `createdAt` con `Clock`.
2. Fija siempre `isSystem = false`; el llamador no puede crear categorías protegidas.
3. Construye la entidad con `createCategory`.
4. Ejecuta `save` y devuelve la entidad.

`UpdateCategoryUseCase`:

1. Busca la categoría por id.
2. Lanza `NotFoundError` si no existe.
3. Lanza `ConflictError` si `isSystem = true`.
4. Conserva `id`, `isSystem` y `createdAt`.
5. Aplica los cambios y vuelve a validar la entidad completa con `createCategory`.
6. Ejecuta `save` y devuelve la entidad actualizada.

`DeleteCategoryUseCase`:

1. Busca la categoría por id.
2. Termina sin error si no existe.
3. Lanza `ConflictError` si es una categoría del sistema.
4. Consulta `ProductRepository.findByCategoryId`.
5. Lanza `ConflictError` si existe al menos un producto asociado.
6. Ejecuta `delete` únicamente cuando la categoría existe, no es del sistema y no está en uso.

### Reglas de tiendas

`CreateStoreUseCase` genera `id` y `createdAt`, construye la entidad con `createStore`, ejecuta `save` y devuelve la entidad.

`UpdateStoreUseCase`:

- Lanza `NotFoundError` si la tienda no existe.
- Aplica `updateStore` conservando `id` y `createdAt`.
- Ejecuta `save` y devuelve la entidad actualizada.

`DeleteStoreUseCase`:

- Termina sin error si la tienda no existe.
- Consulta `ProductRepository.findByStoreId` cuando existe.
- Lanza `ConflictError` si tiene productos asociados.
- Ejecuta `delete` solamente cuando no está en uso.

### Reglas de productos

`CreateProductUseCase`:

1. Genera `id`, `createdAt` y `updatedAt`; ambas fechas proceden de la misma llamada a `Clock.today()`.
2. Construye el producto mediante `createProduct`.
3. Comprueba que `categoryId` existe mediante `CategoryRepository.findById`.
4. Si `storeId` tiene valor, comprueba que existe mediante `StoreRepository.findById`.
5. Lanza `NotFoundError` para cualquier referencia ausente y no ejecuta `save`.
6. Guarda y devuelve el producto válido.

`UpdateProductUseCase`:

1. Busca el producto y lanza `NotFoundError` si no existe.
2. Aplica los cambios con `updateProduct`, conserva `createdAt` y fija `updatedAt` con `Clock`.
3. Valida la categoría y la tienda opcional de la entidad resultante, aunque sus identificadores no hayan cambiado.
4. Si `purchaseDate` cambia, consulta `WarrantyRepository.findByProductId`.
5. Lanza `ConflictError` si alguna garantía tendría `startDate < purchaseDate` después del cambio.
6. No ejecuta `save` cuando una referencia falta o una garantía quedaría inválida.
7. Guarda y devuelve el producto actualizado cuando todas las comprobaciones terminan correctamente.

La semántica de campos opcionales y borrado de valores sigue siendo la de `updateProduct`; esta spec no la redefine.

### Borrado del agregado de producto

`DeleteProductUseCase` ejecuta la comprobación de existencia y toda la cascada dentro de una única llamada a `TransactionManager.runInTransaction`.

Orden de operaciones:

1. Buscar el producto por id.
2. Si no existe, terminar sin ejecutar consultas ni borrados adicionales.
3. Obtener y eliminar los adjuntos con dueño `('product', productId)`.
4. Obtener las garantías mediante `findByProductId`.
5. Para cada garantía, en orden secuencial:
   - Obtener y eliminar sus adjuntos con dueño `('warranty', warrantyId)`.
   - Obtener y eliminar sus recordatorios mediante `findByWarrantyId`.
   - Obtener sus reclamaciones mediante `findByWarrantyId`.
   - Para cada reclamación, obtener y eliminar sus adjuntos con dueño `('claim', claimId)` y después eliminar la reclamación.
   - Eliminar la garantía.
6. Eliminar el producto al final.

Restricciones:

- Los borrados utilizan únicamente los métodos `findById`, `findAll`, consultas por relación y `delete` ya existentes.
- No se añaden consultas `deleteBy*` ni borrados masivos.
- Las operaciones sobre una garantía terminan antes de procesar la siguiente.
- Un error interrumpe la operación y llega al llamador sin fallback.
- La cascada elimina metadatos persistidos, no archivos físicos ni notificaciones externas.

### Pruebas

Cada implementación tendrá su suite reflejada:

```text
src/products/application/use-cases/create-product.use-case.ts
tests/products/application/use-cases/create-product.use-case.test.ts
```

Convenciones:

- Dobles de puertos tipados con los contratos existentes.
- Datos y helpers locales a cada suite; no crear una factoría global de mocks.
- No instanciar repositorios SQLite ni importar infraestructura.
- Cubrir el resultado esperado y las interacciones esenciales de cada caso de uso.
- Cubrir ausencia y conflicto cuando formen parte del contrato.
- Comprobar que los errores de factorías y puertos se propagan.
- Comprobar que no se ejecuta `save` o `delete` cuando una regla impide continuar.
- No repetir toda la matriz de invariantes ya cubierta por las pruebas de entidades.
- En `DeleteProductUseCase`, verificar la cascada completa, el orden, el callback transaccional, el caso sin dependencias, el producto ausente y la propagación de errores.

---

## Implementation plan

1. Crear `clock.ts`, `id-generator.ts`, `transaction-manager.ts` y `application.errors.ts` con los contratos compartidos y las clases de error. Manual test: `npx.cmd tsc --noEmit` no añade errores nuevos.
2. Crear `get-category-by-id.use-case.ts` y `list-categories.use-case.ts` con sus dos suites, cubriendo entidad, ausencia, listado y propagación de errores.
3. Crear `create-category.use-case.ts` y su suite, verificando `isSystem = false`, generación de datos, factoría, guardado y resultado.
4. Crear `update-category.use-case.ts` y su suite, cubriendo actualización, ausencia, protección de categorías del sistema y ausencia de escritura en errores.
5. Crear `delete-category.use-case.ts` y su suite, cubriendo idempotencia, protección del sistema, conflicto por productos y borrado permitido. Manual test: `npm test` finaliza con código `0`.
6. Crear `get-store-by-id.use-case.ts` y `list-stores.use-case.ts` con sus dos suites.
7. Crear `create-store.use-case.ts` y su suite, verificando generación de identidad y fecha, factoría, guardado y resultado.
8. Crear `update-store.use-case.ts` y su suite, cubriendo cambios parciales, conservación de campos y ausencia.
9. Crear `delete-store.use-case.ts` y su suite, cubriendo idempotencia, conflicto por productos y borrado permitido. Manual test: `npm test` finaliza con código `0`.
10. Crear `get-product-by-id.use-case.ts`, `list-products.use-case.ts`, `list-products-by-category.use-case.ts` y `list-products-by-store.use-case.ts` con sus cuatro suites.
11. Crear `create-product.use-case.ts` y su suite, cubriendo éxito, tienda opcional, referencias ausentes, errores de dominio y ausencia de guardado en fallos.
12. Crear `update-product.use-case.ts` y su suite, cubriendo actualización, referencias, cambio de tienda, cambio válido o inválido de `purchaseDate`, garantías incompatibles y ausencia de guardado en fallos.
13. Crear `delete-product.use-case.ts` y su suite con la cascada transaccional completa de adjuntos, recordatorios, reclamaciones, garantías y producto. Manual test: `npm test` ejecuta las 43 suites resultantes con código `0` y `npx.cmd tsc --noEmit` no añade errores nuevos.

---

## Acceptance criteria

- [ ] Existen `Clock`, `IdGenerator` y `TransactionManager` en las rutas exactas definidas.
- [ ] Existen `ApplicationError`, `NotFoundError` y `ConflictError` en `src/shared/application/errors/application.errors.ts`.
- [ ] Los puertos no importan frameworks, Expo, React Native ni infraestructura concreta.
- [ ] Existen los 17 casos de uso en `src/<feature>/application/use-cases/` con los nombres exactos definidos.
- [ ] Cada caso de uso es una clase con dependencias inyectadas por constructor y expone `execute`.
- [ ] Los tipos de entrada y salida están junto a su caso de uso; no existen DTO ni archivos de dependencias adicionales.
- [ ] Crear y actualizar devuelven la entidad guardada; eliminar devuelve `void`.
- [ ] `getById` devuelve entidad o `null` y las listas devuelven arrays de solo lectura.
- [ ] Ningún caso de uso instancia un repositorio ni importa clases de `infrastructure/`, React o Expo.
- [ ] `CreateCategoryUseCase` fija `isSystem = false` y genera `id` y `createdAt` mediante puertos.
- [ ] `UpdateCategoryUseCase` conserva identidad, fecha de creación y condición de categoría del sistema.
- [ ] Actualizar o eliminar una categoría del sistema produce `ConflictError` antes de cualquier escritura.
- [ ] Eliminar una categoría con productos asociados produce `ConflictError` y no llama a `delete`.
- [ ] Actualizar una categoría inexistente produce `NotFoundError`.
- [ ] Eliminar una categoría o tienda inexistente termina sin error.
- [ ] Eliminar una tienda con productos asociados produce `ConflictError` y no llama a `delete`.
- [ ] Actualizar una tienda inexistente produce `NotFoundError`.
- [ ] Crear o actualizar un producto comprueba la categoría y la tienda opcional mediante sus puertos.
- [ ] Una referencia ausente produce `NotFoundError` y evita el guardado del producto.
- [ ] `CreateProductUseCase` utiliza la misma fecha para `createdAt` y `updatedAt`.
- [ ] `UpdateProductUseCase` conserva `createdAt` y actualiza `updatedAt` mediante `Clock`.
- [ ] Un cambio de `purchaseDate` que deja una garantía con `startDate` anterior produce `ConflictError` y evita el guardado.
- [ ] Las consultas por categoría o tienda no añaden validación de padre, ordenamiento ni paginación.
- [ ] `DeleteProductUseCase` ejecuta toda su lectura y escritura dentro de `runInTransaction`.
- [ ] La cascada elimina adjuntos del producto, garantías, recordatorios, reclamaciones y adjuntos de cada dueño antes de eliminar el producto.
- [ ] Los adjuntos de cada reclamación se eliminan antes que la reclamación y las dependencias de cada garantía antes que la garantía.
- [ ] El borrado de un producto inexistente no ejecuta consultas ni borrados adicionales.
- [ ] Un error durante la cascada se propaga sin fallback ni borrados posteriores al punto de fallo.
- [ ] Ningún borrado invoca operaciones sobre archivos físicos o notificaciones.
- [ ] Los errores de dominio y de puertos llegan al llamador sin wrappers.
- [ ] Existen las 17 suites nuevas bajo `tests/`, con rutas reflejadas desde `src/`.
- [ ] Las pruebas unitarias no instancian repositorios SQLite ni ejecutan SQLite real.
- [ ] Las pruebas comprueban que las operaciones inválidas no ejecutan escrituras.
- [ ] `npm test` ejecuta las 43 suites resultantes (26 existentes y 17 nuevas) con código `0`.
- [ ] `npx.cmd tsc --noEmit` no añade errores nuevos respecto al error preexistente documentado.
- [ ] No se modifican entidades, value objects, contratos de repositorio, mappers, repositorios, migraciones ni pantallas.
- [ ] No se añaden `index.ts`, `deleteBy*`, DTO separados, composition root ni configuración nueva.

---

## Decisions

- **Yes:** Dividir los casos de uso en tres specs verticales. La entrega completa atraviesa ocho módulos y una única spec dificultaría cerrar sus reglas y revisar sus pruebas.
- **Yes:** SPEC 07 limitada a categorías, tiendas y productos. Las verticales de garantías y de adjuntos/configuración se definirán por separado.
- **Yes:** Un archivo por intención de aplicación. Hace explícitos los contratos y evita casos de uso CRUD genéricos.
- **No:** Unificar consultas mediante parámetros opcionales. Ocultaría intenciones que los puertos ya exponen como operaciones concretas.
- **Yes:** `application/use-cases` en singular. Mantiene la convención de las specs anteriores y de Clean Architecture.
- **No:** `applications/use-cases` en plural. El ejemplo inicial queda sustituido por la convención ya establecida en el proyecto.
- **Yes:** Clases con `execute` y dependencias por constructor. Facilita la inyección de puertos y el uso de dobles sin instanciar infraestructura.
- **No:** Funciones factoría para los casos de uso. Aunque las entidades son funcionales, los casos de uso concentran dependencias y orquestación.
- **Yes:** Tipos de entrada y salida junto a cada caso de uso. Evita archivos DTO sin responsabilidad independiente.
- **Yes:** `Clock` e `IdGenerator` en `shared/domain/services`. Son puertos compartidos ya previstos como servicios de dominio en las specs anteriores.
- **Yes:** `TransactionManager` en `shared/application/ports`. La atomicidad de una cascada es una necesidad de aplicación.
- **No:** Adaptadores concretos en esta entrega. El alcance solicitado se limita a casos de uso, pruebas y sus contratos mínimos.
- **Yes:** Errores de aplicación para ausencias que impiden comandos y para conflictos de estado. Distingue estos resultados de las invariantes de dominio.
- **No:** `NotFoundError` de dominio. SPEC 03 decidió que la ausencia en un repositorio es un estado normal representado por `null`.
- **Yes:** `getById` devuelve `null`; las actualizaciones y referencias ausentes lanzan `NotFoundError`. Las consultas expresan ausencia mientras que los comandos no pueden continuar sin su entidad.
- **Yes:** Crear y actualizar devuelven la entidad. El repositorio conserva `save(entity): Promise<void>`, pero el llamador recibe el resultado construido por la factoría sin releerlo.
- **Yes:** Categorías del sistema de solo lectura también en aplicación. Evita depender exclusivamente de errores técnicos de triggers.
- **No:** Permitir que el llamador fije `isSystem`. Las categorías protegidas proceden únicamente de `SYSTEM_CATEGORY_SEEDS`.
- **Yes:** Validar referencias desde los casos de uso de producto. Produce errores significativos antes de llegar a SQLite.
- **No:** Delegar referencias a claves foráneas. La aplicación no debe depender de mensajes técnicos para distinguir una categoría o tienda ausente.
- **Yes:** Rechazar el borrado de categorías y tiendas en uso. Evita borrados destructivos inesperados y errores técnicos de `ON DELETE RESTRICT`.
- **No:** Borrar productos al eliminar su categoría o tienda. Convertiría una operación de catálogo simple en una cascada de múltiples agregados.
- **Yes:** Rechazar fechas de compra incompatibles con garantías. Impide persistir productos que harían fallar la rehidratación de sus garantías.
- **No:** Ajustar automáticamente `Warranty.startDate`. Cambiaría datos de garantía sin una decisión explícita del usuario.
- **Yes:** Cascada de producto dentro de un puerto transaccional. La operación debe poder ejecutarse como una unidad atómica sin acoplar application a SQLite.
- **No:** Cascada sin transacción. Un fallo intermedio podría dejar el agregado parcialmente eliminado.
- **Yes:** Utilizar los contratos existentes y borrados individuales. No requiere ampliar repositorios ni añadir `deleteBy*`.
- **Yes:** Limitar la cascada a datos persistidos. La gestión física de archivos y notificaciones necesita puertos y reglas propios.
- **No:** Añadir `FileStorage` o `NotificationScheduler` a esta spec. Introduciría efectos externos que no pueden hacerse rollback con la transacción de datos.
- **Yes:** Pruebas unitarias con dobles de puertos y Jest ya configurado. Aíslan application de infraestructura sin modificar el harness existente.
- **No:** SQLite real en estas suites. La integración y el rollback real requieren una entrega de infraestructura específica.

---

## Risks

| Risk                                                                                         | Mitigation                                                                                                                                                  |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TransactionManager` todavía no tiene adaptador concreto                                     | Mantener el puerto pequeño y exigir en la futura integración que los repositorios participen en la misma transacción SQLite.                                |
| Las pruebas con dobles no demuestran rollback ni aislamiento real                            | Verificar el callback y la propagación de errores aquí; añadir una prueba de integración cuando exista el adaptador transaccional.                          |
| El borrado deja archivos físicos y notificaciones externas sin limpiar                       | Declarar explícitamente estos efectos fuera de alcance y tratarlos en las verticales de recordatorios y adjuntos antes de conectar el flujo completo de UI. |
| La cascada realiza múltiples consultas y borrados por garantía                               | Conservar los contratos existentes para no optimizar prematuramente; medir con datos reales antes de proponer operaciones masivas.                          |
| La validación de `purchaseDate` no sustituye las invariantes de futuros comandos de garantía | Exigir que los futuros casos de uso de garantías sigan validando contra la fecha de compra actual del producto.                                             |

---

## What is **not** in this spec

- Casos de uso de garantías, recordatorios, reclamaciones, adjuntos o configuración.
- Adaptadores concretos de reloj, generación de ids o transacciones.
- Composition root o integración con UI.
- Gestión de archivos físicos o cancelación de notificaciones.
- Cambios en dominio, contratos, mappers, repositorios o migraciones.
- Métodos `deleteBy*`, ordenamiento, filtros, búsqueda o paginación.
- Pruebas con SQLite real o pruebas E2E.
- Barrel exports y cambios de configuración.
- Corrección del error preexistente de `app-tabs.web.tsx`.

Each one of those, if it lands, goes in its own spec.
