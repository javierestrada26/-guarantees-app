# SPEC 12 — Integración real de la interfaz con SQLite

> **Status:** Implementado
> **Depends on:** SPEC 11
> **Date:** 2026-12-07
> **Objective:** Sustituir la capa demo por SQLite y ajustar el dominio y las migraciones mínimas necesarias para que la misma interfaz opere con datos reales persistentes.

---

## Why this spec exists

SPEC 11 deja la interfaz funcionando sobre adaptadores en memoria. Ese estado permite validar el diseño, pero no persiste nada y obliga a mantener una segunda fuente de datos. Esta spec cambia solo el borde de infraestructura y los contratos mínimos afectados, de modo que la presentación y los casos de uso de SPEC 11 se conserven y el usuario tenga una aplicación real con base vacía.

---

## Scope

**In:**

- Instalar `expo-crypto` con `npx.cmd expo install expo-crypto`.
- Añadir `defaultWarrantyMonths` a la entidad `Settings`:
  - Entero entre 1 y 240.
  - Valor por defecto `12`.
- Actualizar los defaults de una instalación nueva a los del prototipo:
  - `currency: 'CLP'`.
  - `locale: 'es-CL'`.
  - `reminderOffsetsDays: [30, 7]`.
  - `notificationsEnabled: true`.
  - `theme: 'light'`.
  - `expiringThresholdDays: 30`.
  - `defaultWarrantyMonths: 12`.
- Actualizar `SettingsRow`, `toSettings`, `toSettingsRow`, el upsert de `SQLiteSettingsRepository` y las suites de Settings.
- Añadir la migración SQLite V4:
  - `DATABASE_VERSION = 4`.
  - Columna `settings.default_warranty_months INTEGER NOT NULL DEFAULT 12` con `CHECK` entre 1 y 240.
  - Renombrar `Electrónica` a `Tecnología` conservando `category-system-electronica`.
  - Renombrar `Vehículos` a `Herramientas` conservando `category-system-vehiculos`.
  - Insertar `Deportes` con id `category-system-deportes`.
  - Insertar `Otros` con id `category-system-otros`.
  - Conservar `Hogar` y `Electrodomésticos`.
  - Gestionar los triggers de categorías del sistema sin desactivarlos permanentemente.
  - Conservar los ajustes existentes; solo añade la columna nueva con valor 12.
  - No modificar las funciones de migración V1, V2 ni V3.
- Crear el composition root real:
  - `SystemClock` con la fecha del dispositivo.
  - `UuidIdGenerator` con `expo-crypto`.
  - `SQLiteTransactionManager` sobre `db.withTransactionAsync`.
  - Instanciación de los ocho repositorios SQLite existentes.
  - Instanciación de los casos de uso existentes y de los seis casos de uso creados en SPEC 11.
  - Apertura única de la base con `openDatabase()`.
  - Cierre de la conexión con `db.closeAsync()` al desmontar el provider.
- Sustituir `createDemoAppDependencies()` por `createAppDependencies()` en el borde de la app.
- Eliminar del runtime los adaptadores demo:
  - `DemoDatabase`.
  - `InMemoryTransactionManager`.
  - `FixedClock`.
  - `SequentialIdGenerator`.
  - Repositorios en memoria de `src/<feature>/infrastructure/repositories/`.
  - Composition root demo.
- Mantener sin cambios funcionales:
  - Rutas.
  - Custom tabs.
  - Componentes de presentación.
  - Stores de Zustand no relacionados con meses por defecto.
  - Hooks de React Query.
  - Casos de uso de SPEC 11.
- Usar `Settings.defaultWarrantyMonths` como fuente del campo “Garantía por defecto” de Ajustes y del formulario de nueva compra.
- Eliminar el store temporal de meses por defecto creado en SPEC 11.
- Respetar `theme: 'system'` si una instalación existente lo tiene:
  - La app resuelve el esquema del sistema.
  - El segmented control muestra el tema efectivo.
  - Elegir Claro u Oscuro sobrescribe la preferencia.
- Añadir confirmación antes de eliminar una compra real.
- Añadir confirmación antes de restaurar datos de ejemplo.
- Crear `ResetToDemoDataUseCase` en `src/products/application/use-cases/reset-to-demo-data.use-case.ts`:
  - Ejecuta en una transacción.
  - Elimina los agregados de producto existentes con la misma cascada que `DeleteProductUseCase`.
  - No modifica categorías del sistema ni ajustes.
  - Reutiliza o crea las tiendas demo por nombre.
  - Inserta las ocho compras, garantías, recordatorios y recibos de SPEC 11.
  - Devuelve la cantidad de compras restauradas.
- Mostrar una base inicialmente vacía:
  - Resumen con cero compras y estado vacío.
  - Compras con estado vacío y botón para registrar la primera compra.
  - Ajustes con los defaults reales.
- Mantener simuladas, hasta SPEC 13, las acciones que requieren archivos o dispositivo:
  - Cámara.
  - Galería.
  - OCR.
  - Exportar PDF.
  - Crear respaldo.
  - Restaurar respaldo.
- Verificar con Playwright la persistencia en web y con checklist manual en Android e iOS.

**Out of scope (for future specs):**

- Cámara, galería, OCR, notificaciones, PDF y respaldos reales.
- Permisos de dispositivo.
- Cambios en entidades distintas de `Settings`.
- Cambios en `Category`, `Store`, `Product`, `Warranty`, `Reminder`, `Claim` o `Attachment`.
- Cambios en los contratos de repositorio.
- Nuevos repositorios SQLite.
- Migración V5 o posteriores.
- Sincronización en la nube.
- Autenticación.
- Supabase.
- EAS.
- Pruebas de integración con SQLite real en Jest; las suites siguen usando dobles.
- Corregir el error preexistente de `app-tabs.web.tsx`; si SPEC 11 eliminó el archivo, ya no existe.

---

## Data model

### Settings extendido

```ts
// src/settings/domain/entities/settings.entity.ts
export interface Settings {
  readonly currency: CurrencyCode;
  readonly locale: string;
  readonly reminderOffsetsDays: readonly number[];
  readonly notificationsEnabled: boolean;
  readonly theme: Theme;
  readonly expiringThresholdDays: number;
  readonly defaultWarrantyMonths: number;
}
```

Validación nueva:

- `defaultWarrantyMonths` entero entre 1 y 240.
- Un valor inválido lanza `DomainValidationError` con campo `defaultWarrantyMonths`.
- `updateSettings` aplica el campo con la misma semántica de cambios parciales.

Defaults nuevos:

```ts
export const DEFAULT_SETTINGS: Settings = createSettings({
  currency: "CLP",
  locale: "es-CL",
  reminderOffsetsDays: [30, 7],
  notificationsEnabled: true,
  theme: "light",
  expiringThresholdDays: 30,
  defaultWarrantyMonths: 12,
});
```

### Fila SQLite

```ts
// src/settings/infrastructure/mappers/settings.mapper.ts
export interface SettingsRow {
  readonly id: number;
  readonly currency: CurrencyCode;
  readonly locale: string;
  readonly reminder_offsets_days: string;
  readonly notifications_enabled: 0 | 1;
  readonly theme: Theme;
  readonly expiring_threshold_days: number;
  readonly default_warranty_months: number;
}
```

Reglas:

- `toSettings` reconstruye `defaultWarrantyMonths` desde `default_warranty_months`.
- `toSettingsRow` serializa `defaultWarrantyMonths` a `default_warranty_months`.
- El upsert incluye la columna nueva.
- Una fila ausente sigue devolviendo `DEFAULT_SETTINGS`.
- Una fila corrupta se propaga sin sustituirse por defaults.

### Migración V4

Estado inicial esperado: base migrada a V3.

Estado final:

```text
DATABASE_VERSION = 4
```

Categorías del sistema finales:

| ID                                  | Nombre            | Origen                       |
| ----------------------------------- | ----------------- | ---------------------------- |
| `category-system-electronica`       | Tecnología        | Renombrada desde Electrónica |
| `category-system-hogar`             | Hogar             | Sin cambios                  |
| `category-system-electrodomesticos` | Electrodomésticos | Sin cambios                  |
| `category-system-vehiculos`         | Herramientas      | Renombrada desde Vehículos   |
| `category-system-deportes`          | Deportes          | Nueva                        |
| `category-system-otros`             | Otros             | Nueva                        |

Reglas:

- Los IDs no cambian.
- Los productos existentes conservan su `category_id`.
- Los triggers de actualización y borrado de categorías del sistema siguen activos al terminar la migración.
- La columna de ajustes se añade con `ALTER TABLE`.
- Los ajustes existentes no se sobrescriben.
- Las funciones `migrateToV1`, `migrateToV2` y `migrateToV3` permanecen congeladas.

### Composition root

```ts
// src/shared/infrastructure/composition/app-dependencies.ts
export interface AppDependencies {
  readonly repositories: {
    readonly category: CategoryRepository;
    readonly store: StoreRepository;
    readonly product: ProductRepository;
    readonly warranty: WarrantyRepository;
    readonly reminder: ReminderRepository;
    readonly claim: ClaimRepository;
    readonly attachment: AttachmentRepository;
    readonly settings: SettingsRepository;
  };
  readonly useCases: {
    readonly registerPurchase: RegisterPurchaseUseCase;
    readonly listPurchaseItems: ListPurchaseItemsUseCase;
    readonly getPurchaseDetails: GetPurchaseDetailsUseCase;
    readonly getWarrantyDashboard: GetWarrantyDashboardUseCase;
    readonly extendProductWarranty: ExtendProductWarrantyUseCase;
    readonly setReminderEnabled: SetReminderEnabledUseCase;
    readonly resetToDemoData: ResetToDemoDataUseCase;
    readonly deleteProduct: DeleteProductUseCase;
    readonly updateSettings: UpdateSettingsUseCase;
  };
}
```

Ciclo de vida:

- `createAppDependencies()` abre la base una sola vez.
- El provider guarda la referencia y cierra la base al desmontar.
- El splash permanece hasta que la composición está lista.
- Los hooks de presentación no conocen `SQLiteDatabase`.

### Caso de uso de restauración

```ts
// src/products/application/use-cases/reset-to-demo-data.use-case.ts
interface ResetToDemoDataResult {
  readonly restoredPurchases: number;
}
```

Reglas:

- Ejecuta en `TransactionManager.runInTransaction`.
- Elimina todos los productos existentes con su cascada completa:
  - Adjuntos del producto.
  - Garantías.
  - Adjuntos de garantía.
  - Recordatorios.
  - Reclamaciones.
  - Adjuntos de reclamación.
- No elimina categorías ni ajustes.
- No elimina tiendas existentes.
- Reutiliza tiendas demo por nombre normalizado.
- Inserta las ocho compras de SPEC 11 con:
  - Categorías del sistema de V4.
  - Garantía base.
  - Extensiones cuando corresponde.
  - Recordatorios `[30, 7]`.
  - Adjunto de recibo cuando corresponde.
- Usa `IdGenerator` y `SystemClock`.
- Devuelve `restoredPurchases: 8`.

---

## Implementation plan

1. Extender `Settings`, `createSettings`, `updateSettings` y `DEFAULT_SETTINGS`, actualizando las suites de entidad y casos de uso. Manual test: `npm test` finaliza con código `0`.
2. Actualizar `SettingsRow`, mapper, upsert y suite de `SQLiteSettingsRepository`. Manual test: `npx.cmd tsc --noEmit` no añade errores.
3. Implementar la migración V4 con su suite de V3→V4, verificando IDs, referencias, triggers y ajustes preservados. Manual test: `npm test` finaliza con código `0`.
4. Instalar `expo-crypto`, implementar `SystemClock` y `UuidIdGenerator`, y añadir `SQLiteTransactionManager` con suite usando un doble de `SQLiteDatabase`. Manual test: la suite de transacciones pasa.
5. Implementar `ResetToDemoDataUseCase` y su suite, cubriendo base vacía, base con datos, conservación de categorías y ajustes, y rollback. Manual test: `npm test` finaliza con código `0`.
6. Crear `createAppDependencies()` y el provider asíncrono que abre y cierra la base, manteniendo el splash hasta estar listo. Manual test: la app arranca sin datos demo.
7. Sustituir el composition root demo por el real y eliminar los archivos demo del runtime. Manual test: una recarga conserva una compra creada.
8. Conectar “Garantía por defecto” a `Settings.defaultWarrantyMonths` y eliminar el store temporal de meses. Manual test: cambiar 12 a 24 persiste tras recargar.
9. Implementar la base vacía con los textos y acciones definidos. Manual test: una instalación nueva muestra cero compras y ningún error.
10. Añadir confirmaciones de eliminación y restauración de datos de ejemplo. Manual test: cancelar no modifica datos y confirmar ejecuta la acción.
11. Verificar la app con Playwright: alta, edición de ajustes, recarga y restauración de ejemplo. Manual test: las capturas quedan en `playwright/spec-12/`.
12. Ejecutar los checklists manuales en Android e iOS y actualizar `AGENTS.md` si cambia algún comando o flujo documentado. Manual test: `npm test` y `npx.cmd tsc --noEmit` no añaden errores.

---

## Acceptance criteria

- [x] `Settings` incluye `defaultWarrantyMonths` validado entre 1 y 240.
- [x] Los defaults nuevos de `Settings` coinciden con los del prototipo.
- [x] `SettingsRow`, mapper, repositorio y upsert incluyen `default_warranty_months`.
- [x] Una fila de ajustes ausente devuelve los nuevos defaults.
- [x] Una fila de ajustes existente conserva todos sus valores tras V4, salvo la columna nueva con valor 12.
- [x] `DATABASE_VERSION` es 4.
- [x] La migración V4 deja exactamente las seis categorías del prototipo.
- [x] Ningún producto pierde su `category_id` durante la migración.
- [x] Los triggers de categorías del sistema siguen activos después de V4.
- [x] Las migraciones V1, V2 y V3 permanecen sin cambios.
- [x] Existe una suite que parte de V3, aplica V4 y verifica el resultado.
- [x] `expo-crypto` se instaló con `npx.cmd expo install`.
- [x] `SystemClock` devuelve la fecha del dispositivo.
- [x] `UuidIdGenerator` genera identificadores únicos.
- [x] `SQLiteTransactionManager` propaga errores y confirma operaciones exitosas.
- [x] `createAppDependencies()` abre una única conexión.
- [x] El provider cierra la conexión al desmontar.
- [x] Ningún hook ni componente importa `SQLiteDatabase`.
- [x] Los adaptadores demo y el composition root demo no existen en el runtime.
- [x] Las pantallas, rutas y casos de uso de SPEC 11 siguen funcionando sin cambios funcionales.
- [x] Una instalación nueva arranca sin compras.
- [x] El Resumen vacío muestra el estado vacío y la acción para registrar la primera compra.
- [x] El formulario de nueva compra usa `Settings.defaultWarrantyMonths`.
- [x] El store temporal de meses por defecto fue eliminado.
- [x] Cambiar la garantía por defecto persiste tras recargar.
- [x] Cambiar moneda, tema, umbral o avisos persiste tras recargar.
- [x] `theme: 'system'` se respeta si viene de una instalación existente.
- [x] Eliminar una compra pide confirmación.
- [x] Cancelar la eliminación no modifica datos.
- [x] Confirmar la eliminación borra el agregado completo.
- [x] Restaurar datos de ejemplo pide confirmación.
- [x] `ResetToDemoDataUseCase` devuelve 8 compras restauradas.
- [x] Restaurar datos de ejemplo no modifica categorías ni ajustes.
- [x] Restaurar datos de ejemplo reemplaza las compras anteriores.
- [x] Cámara, galería, OCR, PDF y respaldos siguen siendo simulaciones.
- [x] Una compra creada sobrevive a una recarga en web.
- [x] Las capturas de persistencia quedan en `playwright/spec-12/`.
- [x] `npm test` ejecuta todas las suites con código `0`.
- [x] `npx.cmd tsc --noEmit` no añade errores nuevos.
- [x] El checklist manual de Android queda completado:
  - Arranque vacío.
  - Alta de compra.
  - Recarga y persistencia.
  - Cambio de ajustes.
  - Eliminación con confirmación.
  - Restauración de datos de ejemplo.
- [x] El checklist manual de iOS queda completado con los mismos pasos.
- [x] No se crea `ios/` ni `android/`.
- [x] No se configura EAS.

---

## Decisions

- **Yes:** Cambiar solo el borde de infraestructura. La UI y los casos de uso ya están validados y no deben reescribirse.
- **No:** Volver a implementar las pantallas sobre SQLite. Duplicaría trabajo y riesgo visual.
- **Yes:** `defaultWarrantyMonths` en `Settings`. Es una preferencia persistida, no un estado del formulario.
- **No:** Mantener la preferencia en Zustand. Se perdería al recargar y duplicaría la fuente de verdad.
- **Yes:** Defaults del prototipo para instalaciones nuevas. El producto final debe abrirse con la misma experiencia validada.
- **No:** Sobrescribir ajustes existentes. Una migración no debe cambiar decisiones ya tomadas por el usuario.
- **Yes:** Migración V4. Permite renombrar categorías y añadir la columna sin romper referencias.
- **No:** Modificar V1–V3. Las versiones publicadas deben permanecer congeladas.
- **Yes:** Conservar IDs de categoría. Evita actualizar claves foráneas y preserves productos existentes.
- **No:** Renombrar IDs. `ON DELETE RESTRICT` y los datos existentes hacen el cambio innecesariamente riesgoso.
- **Yes:** Renombrar `Vehículos` a `Herramientas`. El prototipo define seis categorías y el dominio actual no usa `Vehículos` en la UI.
- **No:** Dejar siete categorías. La lista real mostraría más opciones que el prototipo.
- **Yes:** Eliminar adaptadores demo del runtime. Evita dos fuentes de datos y código muerto.
- **No:** Mantenerlos “por si acaso”. Las pruebas ya usan dobles locales por convención del proyecto.
- **Yes:** Transacciones SQLite. Alta, borrado y restauración son operaciones de múltiples tablas.
- **No:** Confiar en escrituras secuenciales sin rollback. Un fallo intermedio dejaría el agregado a medias.
- **Yes:** Base inicial vacía. Los datos de ejemplo no deben mezclarse con datos reales del usuario.
- **No:** Sembrar las ocho compras automáticamente. La acción explícita “Restaurar datos de ejemplo” cubre ese caso.
- **Yes:** Confirmar eliminación y restauración. Ambas son destructivas con datos persistentes.
- **No:** Mantener eliminación inmediata del demo. En SQLite un toque accidental borraría datos reales.
- **Yes:** Simular archivos hasta SPEC 13. Los permisos y módulos nativos son un riesgo independiente.
- **No:** Implementar cámara o PDF aquí. Ampliaría el alcance y exigiría development build antes de tiempo.
- **Yes:** Usar `expo-crypto`. Es el módulo first-party recomendado para identidad real.
- **No:** Implementar UUID a mano. Introduciría un mecanismo propio sin necesidad.

---

## Risks

| Riesgo                                                               | Mitigación                                                                                             |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| La migración renombra filas protegidas por triggers                  | Gestionar los triggers dentro de la migración y recrearlos antes de terminar; suite V3→V4 obligatoria. |
| Una instalación antigua tiene productos en `Vehículos`               | El ID no cambia; solo cambia el nombre a Herramientas y la referencia sigue válida.                    |
| `ALTER TABLE` con `NOT NULL` puede variar entre versiones de SQLite  | Se añade con `DEFAULT 12`, valor válido para todas las filas existentes.                               |
| El usuario puede confundir `Herramientas` con el antiguo `Vehículos` | El cambio se documenta en la spec y la UI no muestra IDs internos.                                     |
| El cierre de la base puede fallar al desmontar                       | Propagar el error al logger del borde sin bloquear el desmontaje.                                      |
| Web requiere WASM y cabeceras COOP/COEP                              | La configuración ya existe en `metro.config.js` y `app.json`.                                          |
| La restauración de ejemplo es destructiva                            | Confirmación explícita y transacción con rollback.                                                     |
| Los checklists nativos pueden quedar sin ejecutar                    | Son criterios de aceptación bloqueantes de esta spec.                                                  |

---

## What is **not** in this spec

- Cámara, galería y OCR reales.
- Notificaciones del sistema.
- Generación o intercambio real de PDF.
- Exportación o importación real de respaldos.
- Cambios en entidades distintas de `Settings`.
- Nuevos repositorios o migraciones posteriores a V4.
- Supabase, autenticación o sincronización.
- EAS y development builds.
- Pruebas con SQLite real dentro de Jest.

Each one, if it lands, goes in its own spec.
