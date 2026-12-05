# SPEC 01 — Entidades y reglas de dominio

> **Status:** Implementado
> **Depends on:** Ninguna
> **Date:** 2026-12-04
> **Objective:** Definir los value objects compartidos, errores del núcleo y las ocho entidades de dominio con sus invariantes y funciones puras de negocio sin dependencias externas.

---

## Scope

**In:**

- Errores base del núcleo en `src/shared/domain/errors/domain.errors.ts`.
- Value objects compartidos y utilidades puras de fecha/moneda en `src/shared/domain/value-objects/` (`IsoDate`, `CurrencyCode`, `Money`).
- Entidad `Category` y sus categorías semilla del sistema en `src/categories/domain/entities/category.entity.ts`.
- Entidad `Store` y sus invariantes en `src/stores/domain/entities/store.entity.ts`.
- Entidad `Product` (raíz de agregado) y validación de `purchasePrice` en `src/products/domain/entities/product.entity.ts`.
- Entidad `Warranty` con cálculo de `endDate`, validación `durationMonths` (entero `1–240`), validación `startDate >= purchaseDate` y cálculo derivado `getWarrantyStatus` en `src/warranties/domain/entities/warranty.entity.ts`.
- Entidad `Reminder` con cálculo de `fireAt = endDate - offsetDays` y planificación pura desde `reminderOffsetsDays` omitiendo fechas pasadas en `src/reminders/domain/entities/reminder.entity.ts`.
- Entidad `Claim` con validación de apertura solo si la garantía no está `expired` y exigencia de `resolvedAt` para estados `resolved` o `rejected` en `src/claims/domain/entities/claim.entity.ts`.
- Entidad `Attachment` con validación polimórfica de dueño (`product | warranty | claim`), tamaño máximo de `10 MB` y MIME permitido (`image/*` o `application/pdf`) en `src/attachments/domain/entities/attachment.entity.ts`.
- Entidad/configuración singleton `Settings` con valores por defecto e invariantes en `src/settings/domain/entities/settings.entity.ts`.

**Out of scope (for future specs):**

- Contratos de repositorios (`*Repository`) y servicios de dominio (`Clock`, `IdGenerator`, `FileStorage`, `NotificationScheduler`).
- Casos de uso en `application/use-cases/` (incluyendo la orquestación de borrado en cascada de `Product` y reprogramación vía puertos de `Reminder`).
- Adaptadores de infraestructura (`expo-sqlite`, `expo-file-system`, `expo-notifications`, `expo-crypto`).
- Pantallas, hooks, controladores y componentes de UI en `presentation/`.
- Configuración e instalación de un framework de pruebas unitarias.

---

## Data model

```ts
// src/shared/domain/value-objects/iso-date.vo.ts
export type IsoDate = string; // 'YYYY-MM-DD'

// src/shared/domain/value-objects/money.vo.ts
export type CurrencyCode =
  | "MXN"
  | "USD"
  | "EUR"
  | "COP"
  | "ARS"
  | "CLP"
  | "PEN";

export interface Money {
  readonly amountCents: number; // entero >= 0
  readonly currency: CurrencyCode;
}

// src/categories/domain/entities/category.entity.ts
export interface Category {
  readonly id: string;
  readonly name: string;
  readonly icon: string; // SF Symbol
  readonly color: string; // #hex
  readonly defaultWarrantyMonths: number;
  readonly isSystem: boolean;
  readonly createdAt: IsoDate;
}

// src/stores/domain/entities/store.entity.ts
export interface Store {
  readonly id: string;
  readonly name: string;
  readonly website?: string;
  readonly phone?: string;
  readonly email?: string;
  readonly address?: string;
  readonly createdAt: IsoDate;
}

// src/products/domain/entities/product.entity.ts
export interface Product {
  readonly id: string;
  readonly name: string;
  readonly brand?: string;
  readonly model?: string;
  readonly serialNumber?: string;
  readonly categoryId: string;
  readonly storeId?: string;
  readonly purchaseDate: IsoDate;
  readonly purchasePrice?: Money;
  readonly imageUri?: string;
  readonly notes?: string;
  readonly createdAt: IsoDate;
  readonly updatedAt: IsoDate;
}

// src/warranties/domain/entities/warranty.entity.ts
export type WarrantyType = "manufacturer" | "store" | "extended";
export type WarrantyStatus = "active" | "expiring" | "expired";

export interface Warranty {
  readonly id: string;
  readonly productId: string;
  readonly type: WarrantyType;
  readonly provider: string;
  readonly startDate: IsoDate;
  readonly durationMonths: number; // entero 1..240
  readonly endDate: IsoDate; // calculado: startDate + durationMonths
  readonly policyNumber?: string;
  readonly coverage?: string;
  readonly contactPhone?: string;
  readonly contactEmail?: string;
  readonly isArchived: boolean;
  readonly createdAt: IsoDate;
  readonly updatedAt: IsoDate;
}

// src/reminders/domain/entities/reminder.entity.ts
export type ReminderStatus = "scheduled" | "sent" | "cancelled";

export interface Reminder {
  readonly id: string;
  readonly warrantyId: string;
  readonly offsetDays: number;
  readonly fireAt: IsoDate; // calculado: Warranty.endDate - offsetDays
  readonly notificationId?: string;
  readonly status: ReminderStatus;
  readonly createdAt: IsoDate;
}

// src/claims/domain/entities/claim.entity.ts
export type ClaimStatus = "open" | "in_progress" | "resolved" | "rejected";

export interface Claim {
  readonly id: string;
  readonly warrantyId: string;
  readonly issue: string;
  readonly status: ClaimStatus;
  readonly ticketNumber?: string;
  readonly openedAt: IsoDate;
  readonly resolvedAt?: IsoDate;
  readonly resolution?: string;
  readonly updatedAt: IsoDate;
}

// src/attachments/domain/entities/attachment.entity.ts
export type AttachmentOwner = "product" | "warranty" | "claim";
export type AttachmentKind =
  | "receipt"
  | "invoice"
  | "warranty_card"
  | "manual"
  | "photo"
  | "other";

export interface Attachment {
  readonly id: string;
  readonly ownerType: AttachmentOwner;
  readonly ownerId: string;
  readonly kind: AttachmentKind;
  readonly fileUri: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly createdAt: IsoDate;
}

// src/settings/domain/entities/settings.entity.ts
export type Theme = "system" | "light" | "dark";

export interface Settings {
  readonly currency: CurrencyCode;
  readonly locale: string;
  readonly reminderOffsetsDays: readonly number[];
  readonly notificationsEnabled: boolean;
  readonly theme: Theme;
  readonly expiringThresholdDays: number;
}
```

Conventions:

- `IsoDate` usa formato `YYYY-MM-DD` (UTC sin desfase horario) y las funciones `addMonths(date, months)`, `subtractDays(date, days)` y `daysBetween(from, to)` operan de forma determinista sobre fechas calendario.
- `Money.amountCents` es siempre un entero mayor o igual a `0`.
- `WarrantyStatus` nunca se persiste en `Warranty`; se calcula mediante `getWarrantyStatus(warranty, today, thresholdDays)`.
- `Attachment` admite como máximo `10 * 1024 * 1024` bytes (`10 MB`) y `mimeType` que cumpla `^image\/.+` o `application/pdf`.

---

## Implementation plan

1. Crear `src/shared/domain/errors/domain.errors.ts` con `DomainError` y `DomainValidationError` para señalizar violaciones de invariantes de negocio.
2. Crear `src/shared/domain/value-objects/iso-date.vo.ts` con el tipo `IsoDate`, validador `isValidIsoDate`, `assertIsoDate` y funciones puras `addMonths`, `subtractDays` y `daysBetween`.
3. Crear `src/shared/domain/value-objects/money.vo.ts` con `CurrencyCode`, `Money`, `SUPPORTED_CURRENCIES` y la factoría `createMoney` que valida `Number.isInteger(amountCents)` y `amountCents >= 0`.
4. Crear `src/categories/domain/entities/category.entity.ts` con la interfaz `Category`, semillas `SYSTEM_CATEGORY_SEEDS` (`Electrónica`, `Hogar`, `Electrodomésticos`, `Vehículos`), y la factoría `createCategory` (validando color `#hex`, `name` no vacío y `defaultWarrantyMonths` entero `1–240`).
5. Crear `src/stores/domain/entities/store.entity.ts` con la interfaz `Store` y las funciones `createStore` y `updateStore` (normalizando campos opcionales y validando `name` no vacío).
6. Crear `src/products/domain/entities/product.entity.ts` con la interfaz `Product` y las funciones `createProduct` y `updateProduct` (validando `name`, `categoryId`, `purchaseDate` y `purchasePrice.amountCents >= 0` vía `createMoney`).
7. Crear `src/warranties/domain/entities/warranty.entity.ts` con `Warranty`, `WarrantyType`, `WarrantyStatus`, `calculateWarrantyEndDate`, `getWarrantyStatus`, `createWarranty` y `updateWarranty` (validando `durationMonths` entero `1–240` y `startDate >= productPurchaseDate`).
8. Crear `src/reminders/domain/entities/reminder.entity.ts` con `Reminder`, `ReminderStatus`, `calculateReminderFireAt`, `createReminder`, `cancelReminder`, `markReminderAsSent` y el helper puro `buildWarrantyRemindersPlan` que calcula los recordatorios para `reminderOffsetsDays` omitiendo aquellos con `fireAt <= today`.
9. Crear `src/claims/domain/entities/claim.entity.ts` con `Claim`, `ClaimStatus`, `openClaim` y `updateClaimStatus` (validando que al abrir la garantía no esté `'expired'` según `getWarrantyStatus` y que los estados `'resolved'` o `'rejected'` exijan `resolvedAt`).
10. Crear `src/attachments/domain/entities/attachment.entity.ts` con `Attachment`, `AttachmentOwner`, `AttachmentKind`, `MAX_ATTACHMENT_SIZE_BYTES` (`10_485_760`), `isAllowedAttachmentMimeType` y `createAttachment`.
11. Crear `src/settings/domain/entities/settings.entity.ts` con `Settings`, `Theme`, `DEFAULT_SETTINGS` y las funciones `createSettings` y `updateSettings` (validando `expiringThresholdDays >= 0` y `reminderOffsetsDays` con enteros positivos).

---

## Acceptance criteria

- [x] Existen los 11 archivos de dominio en sus rutas correspondientes bajo `src/shared/domain/` y `src/<feature>/domain/entities/`.
- [x] Ningún archivo dentro de `domain/` importa `react`, `react-native`, `expo-*`, ni módulos de `application/`, `infrastructure/` o `presentation/`.
- [x] `createMoney` lanza `DomainValidationError` si `amountCents` es negativo o decimal.
- [x] `createWarranty` calcula automáticamente `endDate = addMonths(startDate, durationMonths)`, rechaza `durationMonths` fuera del rango entero `1–240` y rechaza `startDate < productPurchaseDate`.
- [x] `getWarrantyStatus(w, today, thresholdDays)` devuelve `'expired'` si `today > w.endDate`, `'expiring'` si `daysBetween(today, w.endDate) <= thresholdDays` y `'active'` en caso contrario.
- [x] `createReminder` calcula `fireAt = subtractDays(warrantyEndDate, offsetDays)` y `buildWarrantyRemindersPlan` omite cualquier offset cuyo `fireAt` sea pasado respecto a `today`.
- [x] `openClaim` lanza `DomainValidationError` si la garantía asociada está `'expired'` en la fecha de apertura, y `updateClaimStatus` exige `resolvedAt` cuando el estado pasa a `'resolved'` o `'rejected'`.
- [x] `createAttachment` lanza `DomainValidationError` si `sizeBytes > 10 * 1024 * 1024` (`10 MB`), `sizeBytes <= 0`, o si `mimeType` no es `image/*` ni `application/pdf`.
- [x] `npx.cmd tsc --noEmit` finaliza sin ningún error de tipos en los archivos de `domain/` creados (manteniendo únicamente el error preexistente documentado en `src/shared/presentation/components/app-tabs.web.tsx`).

---

## Decisions

- **Yes:** Tipos e interfaces inmutables con funciones/factorías puras (`createX`, `updateX`, `getWarrantyStatus`) en cada `<entidad>.entity.ts`. Es idiomático en TypeScript estricto, compatible con React Compiler y sigue el ejemplo de la página 2 del PDF.
- **No:** Clases con constructores privados y métodos mutables. Añaden boilerplate de serialización sin ventaja para este modelo.
- **Yes:** Un módulo por entidad en plural (`categories`, `stores`, `products`, `warranties`, `reminders`, `claims`, `attachments`, `settings`) más `shared`. Respeta la convención `src/<feature>/domain/entities/<entidad>.entity.ts` de `@clean-architecture`.
- **No:** Agrupar `reminders` y `claims` dentro de `src/warranties/`. Dificulta escalar casos de uso y vistas independientes por módulo más adelante.
- **Yes:** Tomar la página 2 del PDF como fuente de verdad para `AttachmentKind` (`'receipt' | 'invoice' | 'warranty_card' | 'manual' | 'photo' | 'other'`) y `CurrencyCode` (`'MXN' | 'USD' | 'EUR' | 'COP' | 'ARS' | 'CLP' | 'PEN'`). El propio JSON marcaba varios literales con `"assumed": true`.
- **No:** Incluir interfaces de repositorios y servicios de dominio en esta spec. Se abordarán en la siguiente spec para acotar esta entrega a entidades, value objects y reglas puras.

---

## Risks

| Risk                                                                                                                 | Mitigation                                                                                              |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Desfases de zona horaria al usar `new Date('YYYY-MM-DD')` en cálculos de `addMonths`, `subtractDays` y `daysBetween` | Parsear `YYYY-MM-DD` en componentes numéricos y operar exclusivamente con `Date.UTC(year, month, day)`. |
| Desbordamiento de día de mes al sumar meses en `endDate` (ej. `2026-01-31` + 1 mes)                                  | Ajustar al último día válido del mes destino en `addMonths` para evitar saltar al mes siguiente.        |

---

## What is **not** in this spec

- Interfaces de repositorios (`WarrantyRepository`, `ProductRepository`, etc.) y servicios (`Clock`, `IdGenerator`, `FileStorage`, `NotificationScheduler`).
- Casos de uso de aplicación (`application/use-cases/`).
- Persistencia SQLite, sistema de archivos, notificaciones locales y generación de UUID (`infrastructure/`).
- Pantallas y componentes React Native (`presentation/` y `src/app/`).

Each one of those, if it lands, goes in its own spec.
