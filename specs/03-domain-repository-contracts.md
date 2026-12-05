# SPEC 03 — Contratos de repositorios de dominio

> **Status:** Implementado
> **Depends on:** SPEC 01
> **Date:** 2026-12-04
> **Objective:** Definir los ocho contratos asíncronos de repositorio de dominio (consultas, guardado y borrado) sin implementaciones ni dependencias de infraestructura.

---

## Scope

**In:**

- Crear un archivo de contrato por entidad en `src/<feature>/domain/repositories/<entidad>.repository.ts`:
  - `CategoryRepository` en `src/categories/domain/repositories/category.repository.ts`.
  - `StoreRepository` en `src/stores/domain/repositories/store.repository.ts`.
  - `ProductRepository` en `src/products/domain/repositories/product.repository.ts`.
  - `WarrantyRepository` en `src/warranties/domain/repositories/warranty.repository.ts`.
  - `ReminderRepository` en `src/reminders/domain/repositories/reminder.repository.ts`.
  - `ClaimRepository` en `src/claims/domain/repositories/claim.repository.ts`.
  - `AttachmentRepository` en `src/attachments/domain/repositories/attachment.repository.ts`.
  - `SettingsRepository` en `src/settings/domain/repositories/settings.repository.ts`.
- Operaciones comunes para los siete repositorios con identificador:
  - `findById(id): Promise<Entity | null>`.
  - `findAll(): Promise<readonly Entity[]>`.
  - `save(entity): Promise<void>` (upsert: alta y actualización).
  - `delete(id): Promise<void>` (idempotente, solo la entidad indicada).
- Consultas por relación:
  - `ProductRepository.findByCategoryId(categoryId)` y `ProductRepository.findByStoreId(storeId)`.
  - `WarrantyRepository.findByProductId(productId)`.
  - `ReminderRepository.findByWarrantyId(warrantyId)` y `ClaimRepository.findByWarrantyId(warrantyId)`.
  - `AttachmentRepository.findByOwner(ownerType, ownerId)`.
- Contrato singleton de `SettingsRepository`:
  - `get(): Promise<Settings>`, devolviendo `DEFAULT_SETTINGS` si aún no existe configuración persistida.
  - `save(settings): Promise<void>`.

**Out of scope (for future specs):**

- Implementaciones de los contratos (adaptadores de `expo-sqlite`, `expo-file-system`, almacenamiento clave-valor, …).
- Servicios y puertos de dominio (`Clock`, `IdGenerator`, `FileStorage`, `NotificationScheduler`).
- Casos de uso en `application/use-cases/` (incluida la orquestación del borrado en cascada de `Product`).
- Borrado en cascada, transacciones y métodos `deleteBy*`.
- Filtros genéricos, ordenamiento, búsqueda y paginación.
- Operaciones específicas para sembrar o proteger las categorías del sistema.
- Modificaciones de entidades, value objects o errores de dominio.
- Pruebas unitarias o de tipos de los contratos.
- Barrel exports (`index.ts`) en `domain/repositories/`.

---

## Data model

Esta spec no modifica entidades ni value objects: solo añade interfaces de contrato. Los ocho contratos:

```ts
// src/categories/domain/repositories/category.repository.ts
import type { Category } from "../entities/category.entity";

export interface CategoryRepository {
  findById(id: string): Promise<Category | null>;
  findAll(): Promise<readonly Category[]>;
  save(category: Category): Promise<void>;
  delete(id: string): Promise<void>;
}
```

```ts
// src/stores/domain/repositories/store.repository.ts
import type { Store } from "../entities/store.entity";

export interface StoreRepository {
  findById(id: string): Promise<Store | null>;
  findAll(): Promise<readonly Store[]>;
  save(store: Store): Promise<void>;
  delete(id: string): Promise<void>;
}
```

```ts
// src/products/domain/repositories/product.repository.ts
import type { Product } from "../entities/product.entity";

export interface ProductRepository {
  findById(id: string): Promise<Product | null>;
  findAll(): Promise<readonly Product[]>;
  findByCategoryId(categoryId: string): Promise<readonly Product[]>;
  findByStoreId(storeId: string): Promise<readonly Product[]>;
  save(product: Product): Promise<void>;
  delete(id: string): Promise<void>;
}
```

```ts
// src/warranties/domain/repositories/warranty.repository.ts
import type { Warranty } from "../entities/warranty.entity";

export interface WarrantyRepository {
  findById(id: string): Promise<Warranty | null>;
  findAll(): Promise<readonly Warranty[]>;
  findByProductId(productId: string): Promise<readonly Warranty[]>;
  save(warranty: Warranty): Promise<void>;
  delete(id: string): Promise<void>;
}
```

```ts
// src/reminders/domain/repositories/reminder.repository.ts
import type { Reminder } from "../entities/reminder.entity";

export interface ReminderRepository {
  findById(id: string): Promise<Reminder | null>;
  findAll(): Promise<readonly Reminder[]>;
  findByWarrantyId(warrantyId: string): Promise<readonly Reminder[]>;
  save(reminder: Reminder): Promise<void>;
  delete(id: string): Promise<void>;
}
```

```ts
// src/claims/domain/repositories/claim.repository.ts
import type { Claim } from "../entities/claim.entity";

export interface ClaimRepository {
  findById(id: string): Promise<Claim | null>;
  findAll(): Promise<readonly Claim[]>;
  findByWarrantyId(warrantyId: string): Promise<readonly Claim[]>;
  save(claim: Claim): Promise<void>;
  delete(id: string): Promise<void>;
}
```

```ts
// src/attachments/domain/repositories/attachment.repository.ts
import type {
  Attachment,
  AttachmentOwner,
} from "../entities/attachment.entity";

export interface AttachmentRepository {
  findById(id: string): Promise<Attachment | null>;
  findAll(): Promise<readonly Attachment[]>;
  findByOwner(
    ownerType: AttachmentOwner,
    ownerId: string,
  ): Promise<readonly Attachment[]>;
  save(attachment: Attachment): Promise<void>;
  delete(id: string): Promise<void>;
}
```

```ts
// src/settings/domain/repositories/settings.repository.ts
import type { Settings } from "../entities/settings.entity";

export interface SettingsRepository {
  /**
   * Devuelve `DEFAULT_SETTINGS` si aún no existe configuración
   * persistida: el estado "sin configurar" nunca sale del repositorio.
   */
  get(): Promise<Settings>;
  save(settings: Settings): Promise<void>;
}
```

Conventions:

- Todos los métodos devuelven `Promise`; el dominio queda listo para adaptadores asíncronos sin comprometerlos a una tecnología concreta.
- `findById` devuelve `null` cuando la entidad no existe; la ausencia es un estado normal, no un error de dominio.
- `save` es un upsert y no devuelve la entidad: las entidades ya llegan construidas y validadas por sus factorías de dominio.
- `delete` es idempotente y elimina únicamente la entidad indicada por `id`; las cascadas se orquestan en casos de uso futuros.
- Las consultas múltiples devuelven `readonly Entity[]` sin paginación, filtros ni orden: se decidirán cuando los casos de uso los requieran.

---

## Implementation plan

1. Crear `src/categories/domain/repositories/category.repository.ts` con la interfaz `CategoryRepository` (cuatro operaciones comunes).
2. Crear `src/stores/domain/repositories/store.repository.ts` con la interfaz `StoreRepository` (cuatro operaciones comunes).
3. Crear `src/products/domain/repositories/product.repository.ts` con las cuatro operaciones comunes más `findByCategoryId` y `findByStoreId`.
4. Crear `src/warranties/domain/repositories/warranty.repository.ts` con las cuatro operaciones comunes más `findByProductId`.
5. Crear `src/reminders/domain/repositories/reminder.repository.ts` con las cuatro operaciones comunes más `findByWarrantyId`.
6. Crear `src/claims/domain/repositories/claim.repository.ts` con las cuatro operaciones comunes más `findByWarrantyId`.
7. Crear `src/attachments/domain/repositories/attachment.repository.ts` con las cuatro operaciones comunes más `findByOwner(ownerType, ownerId)`.
8. Crear `src/settings/domain/repositories/settings.repository.ts` con el contrato singleton `get` (con fallback documentado a `DEFAULT_SETTINGS`) y `save`.

---

## Acceptance criteria

- [x] Existen los ocho archivos de contrato bajo `src/<feature>/domain/repositories/` con los nombres exactos de esta spec.
- [x] Cada contrato importa únicamente tipos de su propio módulo de entidad (sin `react`, `react-native`, `expo-*`, ni módulos de `application/`, `infrastructure/` o `presentation/`).
- [x] Los siete repositorios con identificador exponen exactamente `findById`, `findAll`, `save` y `delete` con las firmas de esta spec.
- [x] `ProductRepository` expone `findByCategoryId` y `findByStoreId`.
- [x] `WarrantyRepository` expone `findByProductId`.
- [x] `ReminderRepository` y `ClaimRepository` exponen `findByWarrantyId`.
- [x] `AttachmentRepository` expone `findByOwner(ownerType, ownerId)` con `AttachmentOwner` como tipo del primer parámetro.
- [x] `SettingsRepository` expone únicamente `get` y `save`, y su documentación indica el fallback a `DEFAULT_SETTINGS`.
- [x] Todos los métodos devuelven `Promise`; `findById` declara `Entity | null` y las consultas múltiples declaran `readonly Entity[]`.
- [x] No existe ninguna implementación de los contratos ni barrel exports (`index.ts`) en `domain/repositories/`.
- [x] Ningún archivo de entidades, value objects o errores de dominio se modifica.
- [x] `npx.cmd tsc --noEmit` no introduce errores nuevos (se mantiene únicamente el error preexistente documentado en `src/shared/presentation/components/app-tabs.web.tsx`).

---

## Decisions

- **Yes:** Interfaces individuales por feature en `src/<feature>/domain/repositories/`. Mantiene cada contrato explícito, descubrible y alineado con la convención de módulos de SPEC 01.
- **No:** Repositorio genérico base (`Repository<T>`). Filtra la abstracción y las consultas por relación exigirían extensiones específicas de todos modos.
- **Yes:** `save(entity): Promise<void>` como upsert. Las entidades son inmutables y llegan validadas por sus factorías; el repositorio no tiene nada que devolver.
- **No:** Métodos `create` y `update` separados. Redundantes para entidades inmutables y filtrarían la estrategia de persistencia hacia el dominio.
- **Yes:** Asincronía con `Promise` y `null` para "no encontrado". Prepara el dominio para adaptadores asíncronos sin definir errores de infraestructura.
- **No:** Un error de dominio tipo `NotFoundError`. La ausencia de una entidad es un estado normal, no una violación de invariante.
- **Yes:** Arrays `readonly Entity[]` sin paginación, filtros ni orden. Ningún caso de uso actual los necesita; añadir un método a una interfaz es una extensión no rompiente.
- **Yes:** `SettingsRepository.get()` devuelve `DEFAULT_SETTINGS` cuando no hay configuración persistida. El estado "sin configurar" nunca sale del repositorio y simplifica los casos de uso.
- **No:** CRUD completo para `Settings`. Es un singleton: `id`, `findAll` y `delete` no tienen sentido para una configuración única.
- **Yes:** `delete` idempotente que borra solo la entidad por `id`. Las cascadas son orquestación de casos de uso, no responsabilidad del repositorio.
- **No:** `deleteByProductId`, `deleteByWarrantyId`, `deleteByOwner` ni borrado en cascada en persistencia. Se abordan en la spec de casos de uso.
- **No:** Métodos especiales para categorías del sistema (sembrado o rechazo de escrituras). Se posponen hasta que exista la spec de adaptadores o sembrado.
- **Yes:** Verificación limitada a `npx.cmd tsc --noEmit`. Las interfaces puras no tienen comportamiento ejecutable que probar.
- **No:** Pruebas unitarias o de tipos para los contratos. Se añadirán junto a las implementaciones, cuando haya comportamiento real que ejercitar.

---

## Risks

| Risk                                                                                                | Mitigation                                                                                                 |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Los contratos se definen antes que los casos de uso, así que algún método puede faltar              | Añadir un método a una interfaz es una extensión no rompiente; queda recogido como out of scope explícito. |
| El fallback de `SettingsRepository.get()` obliga a toda implementación a conocer `DEFAULT_SETTINGS` | Queda documentado en el contrato; el adaptador importa la constante del propio dominio.                    |

---

## What is **not** in this spec

- Implementaciones de los contratos (adaptadores SQLite, sistema de archivos, almacenamiento clave-valor).
- Servicios y puertos de dominio (`Clock`, `IdGenerator`, `FileStorage`, `NotificationScheduler`).
- Casos de uso de aplicación (`application/use-cases/`).
- Borrado en cascada, transacciones y consultas `deleteBy*`.
- Filtros, ordenamiento, búsqueda y paginación.
- Sembrado o protección de categorías del sistema.
- Pruebas unitarias o de tipos.
- Barrel exports (`index.ts`).
- Modificaciones de entidades, value objects o errores de dominio.

Each one of those, if it lands, goes in its own spec.
