# SPEC 11 — Interfaz del prototipo con datos demo

> **Status:** Implementado
> **Depends on:** SPEC 10
> **Date:** 2026-12-07
> **Objective:** Reproducir toda la interfaz del prototipo con navegación real, datos demo en memoria y verificación visual automatizada, dejando la persistencia real y las capacidades de dispositivo para specs posteriores.

---

## Why this spec exists

El prototipo de `references/app-prototype/` mezcla en un solo archivo la UI, las reglas de negocio y una persistencia local de demostración. Esta spec separa esas responsabilidades: la presentación se implementa por módulo de funcionalidad, las reglas de orquestación viven en casos de uso y los datos demo se sirven mediante adaptadores en memoria que implementan los puertos ya existentes. Así, SPEC 12 puede cambiar la persistencia sin reescribir la UI.

---

## Scope

**In:**

- Instalar con `npx.cmd expo install`:
  - `zustand`.
  - `@tanstack/react-query`.
  - `@expo-google-fonts/bricolage-grotesque`.
  - `@expo-google-fonts/geist`.
  - `@expo-google-fonts/geist-mono`.
- Reproducir la UI interna del prototipo en Android, iOS y web:
  - Resumen.
  - Compras con búsqueda, filtros y lista.
  - Ajustes.
  - Detalle de compra.
  - Hoja de extensión de garantía.
  - Hoja de documento de reclamo.
  - Flujo completo de nueva compra:
    - Origen.
    - Cámara simulada.
    - Galería simulada.
    - Lectura simulada del recibo.
    - Formulario manual y formulario con datos detectados.
  - Toasts de confirmación y error.
- Implementar rutas reales de Expo Router:
  - `/` para Resumen.
  - `/purchases` para Compras.
  - `/purchases/new` para Nueva compra.
  - `/products/[id]` para Detalle.
  - `/settings` para Ajustes.
- Sustituir `NativeTabs` por custom tabs compartidas basadas en `expo-router/ui`.
- Eliminar la variante web duplicada `app-tabs.web.tsx` cuando la implementación compartida la haga innecesaria.
- Retirar los archivos de la pantalla inicial de ejemplo cuando ninguna ruta los referencie:
  - `src/app/explore.tsx`.
  - Componentes starter no reutilizados (`animated-icon`, `hint-row`, `web-badge`, `collapsible` y equivalentes).
- Cargar las fuentes del prototipo:
  - Bricolage Grotesque 500, 600 y 700.
  - Geist 400, 500 y 600.
  - Geist Mono 400 y 500.
- Extender los tokens de tema en `src/shared/presentation/constants/theme.ts` con la paleta del prototipo y un tema oscuro explícito.
- Usar React Query para todas las operaciones asíncronas contra los casos de uso.
- Usar Zustand solo para estado efímero de UI:
  - Filtros de Compras.
  - Paso del flujo de nueva compra.
  - Estado del formulario de alta.
  - Hojas visibles.
  - Toast activo.
  - Preferencia visual de meses por defecto.
- Crear adaptadores en memoria que implementen los ocho contratos de repositorio existentes.
- Crear un `TransactionManager` en memoria con rollback real mediante snapshots del estado demo.
- Crear casos de uso de orquestación reutilizables y sus pruebas:
  - `RegisterPurchaseUseCase`.
  - `ListPurchaseItemsUseCase`.
  - `GetPurchaseDetailsUseCase`.
  - `GetWarrantyDashboardUseCase`.
  - `ExtendProductWarrantyUseCase`.
  - `SetReminderEnabledUseCase`.
- Reutilizar los casos de uso existentes para:
  - Consultar categorías, tiendas, productos, garantías, recordatorios, adjuntos y ajustes.
  - Actualizar ajustes.
  - Crear adjuntos.
  - Eliminar el agregado de producto.
- Usar la fecha fija `2026-11-19` y las ocho compras del prototipo como datos demo.
- Restablecer los datos demo en cada arranque de la aplicación.
- Simular cámara, galería, OCR, PDF, exportación e importación de respaldo con los mismos comportamientos y tiempos del prototipo.
- Añadir estados de carga con skeletons, estados de error con reintento y estados vacíos coherentes con el diseño.
- Verificar la interfaz con Playwright a `402×874` y realizar un smoke test a `360×800`.
- Actualizar `AGENTS.md` para reflejar que la barra de pestañas ya no usa `NativeTabs`.

**Out of scope (for future specs):**

- Persistencia real con SQLite.
- Cámara, galería, OCR, notificaciones, PDF y respaldos reales.
- Permisos de dispositivo y development builds.
- Datos del usuario reales y migraciones.
- Cambios en entidades, value objects, errores de dominio, contratos de repositorio, mappers, repositorios SQLite o migraciones.
- Añadir `defaultWarrantyMonths` a la entidad `Settings`.
- Notificaciones del sistema.
- Compartir archivos reales.
- Exportar o importar archivos físicos.
- Pruebas E2E automatizadas con un runner permanente.
- Configurar EAS.
- Crear `ios/` o `android/`.
- Corregir el error preexistente de `app-tabs.web.tsx` como objetivo aislado; si el archivo desaparece por la nueva navegación, el error desaparece con él.

---

## Data model

Esta spec no modifica entidades de dominio. Introduce resultados de aplicación, estado demo y estado efímero de UI.

### Datos demo

```text
DEMO_TODAY = '2026-11-19'
```

Categorías demo:

| Nombre            | ID                                | Código de tarjeta |
| ----------------- | --------------------------------- | ----------------- |
| Tecnología        | `category-demo-tecnologia`        | TEC               |
| Electrodomésticos | `category-demo-electrodomesticos` | ELE               |
| Hogar             | `category-demo-hogar`             | HOG               |
| Herramientas      | `category-demo-herramientas`      | HER               |
| Deportes          | `category-demo-deportes`          | DEP               |
| Otros             | `category-demo-otros`             | OTR               |

Compras demo:

| Producto                      | Tienda      | Fecha      | Precio CLP | Categoría         | Garantía | Extensiones                       | Recibo |
| ----------------------------- | ----------- | ---------- | ---------: | ----------------- | -------: | --------------------------------- | ------ |
| Refrigerador Samsung No Frost | Falabella   | 2024-11-28 |     649990 | Electrodomésticos |       12 | Póliza 12 m · Falabella Extendida | Sí     |
| MacBook Air M3                | Apple Store | 2025-12-10 |    1299990 | Tecnología        |       12 | —                                 | Sí     |
| iPhone 16                     | Entel       | 2026-01-15 |     999990 | Tecnología        |       12 | —                                 | Sí     |
| Lavadora LG 9 kg              | Ripley      | 2025-03-15 |     459990 | Electrodomésticos |       24 | —                                 | No     |
| Taladro Bosch GSB 13          | Sodimac     | 2026-09-01 |      89990 | Herramientas      |       24 | —                                 | Sí     |
| Bicicleta Trek Marlin 5       | Trek Store  | 2026-04-10 |     549990 | Deportes          |       12 | Meses extra 12 m                  | Sí     |
| Audífonos Sony WH-1000XM5     | Paris       | 2025-06-03 |     329990 | Tecnología        |       12 | —                                 | Sí     |
| Sofá modular 3 cuerpos        | Homy        | 2026-02-20 |     789990 | Hogar             |        6 | —                                 | No     |

Ajustes demo iniciales:

```ts
{
  currency: 'CLP',
  locale: 'es-CL',
  reminderOffsetsDays: [30, 7],
  notificationsEnabled: true,
  theme: 'light',
  expiringThresholdDays: 30,
}
```

Reglas de seed:

- Cada compra crea su `Product`, su `Warranty` base y sus recordatorios.
- `WarrantyType` se mapea así:
  - `manufacturer` para la garantía de fábrica.
  - `store` para los meses extra.
  - `extended` para la segunda póliza.
- Los recordatorios se generan para los offsets `[30, 7]`.
- Un recordatorio con `fireAt <= DEMO_TODAY` se siembra como `sent`.
- Un recordatorio futuro se siembra como `scheduled`.
- Un recibo se representa como `Attachment` con:
  - `ownerType: 'product'`.
  - `kind: 'receipt'`.
  - `mimeType: 'image/jpeg'`.
  - `fileUri: 'demo://receipts/<productId>.jpg'`.
  - `sizeBytes: 204800`.

### Resultados de aplicación

```ts
// src/products/application/use-cases/list-purchase-items.use-case.ts
interface PurchaseItemFilters {
  readonly query?: string;
  readonly categoryId?: string;
  readonly storeId?: string;
  readonly status?: WarrantyStatus | "all";
}

interface PurchaseItem {
  readonly product: Product;
  readonly store: Store | null;
  readonly category: Category;
  readonly warranty: Warranty;
  readonly status: WarrantyStatus;
  readonly daysLeft: number;
}
```

```ts
// src/warranties/application/use-cases/get-warranty-dashboard.use-case.ts
interface DashboardSummary {
  readonly totalCount: number;
  readonly activeCount: number;
  readonly protectedAmount: Money;
  readonly activeWarranties: number;
  readonly expiringWarranties: number;
  readonly expiredWarranties: number;
  readonly expiringThisMonth: number;
  readonly remindersNext30Days: number;
  readonly upcoming: readonly PurchaseItem[];
}
```

```ts
// src/products/application/use-cases/get-purchase-details.use-case.ts
interface PurchaseDetails {
  readonly product: Product;
  readonly store: Store | null;
  readonly category: Category;
  readonly warranties: readonly Warranty[];
  readonly reminders: readonly Reminder[];
  readonly receipt: Attachment | null;
  readonly today: IsoDate;
  readonly expiringThresholdDays: number;
}
```

```ts
// src/products/application/use-cases/register-purchase.use-case.ts
interface RegisterPurchaseInput {
  readonly productName: string;
  readonly storeName: string;
  readonly categoryId: string;
  readonly purchaseDate: IsoDate;
  readonly purchasePrice?: Money;
  readonly warrantyMonths: number;
  readonly receipt?: ReceiptInput;
}

interface ReceiptInput {
  readonly fileName: string;
  readonly fileUri: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
}
```

```ts
// src/warranties/application/use-cases/extend-product-warranty.use-case.ts
interface ExtendWarrantyInput {
  readonly productId: string;
  readonly kind: "store" | "extended";
  readonly months: number;
  readonly provider?: string;
}
```

Reglas de los casos de uso:

- `RegisterPurchaseUseCase`:
  - Usa una única fecha de `Clock.today()` para todos los `createdAt` y `updatedAt`.
  - Normaliza el nombre de tienda y la reutiliza si ya existe una con el mismo nombre sin distinguir mayúsculas.
  - Crea la tienda si no existe.
  - Crea el producto, la garantía base y los recordatorios de `Settings.reminderOffsetsDays`.
  - Crea el adjunto de recibo solo cuando se recibe `receipt`.
  - Ejecuta todo dentro de `TransactionManager.runInTransaction`.
  - Devuelve los IDs creados.
- `ListPurchaseItemsUseCase`:
  - Filtra por texto, categoría, tienda y estado.
  - Ordena primero las garantías no vencidas y después por días restantes ascendente.
  - Devuelve el estado calculado con `getWarrantyStatus`.
- `GetWarrantyDashboardUseCase`:
  - Excluye las compras vencidas del dinero protegido.
  - Cuenta los vencimientos del mes actual.
  - Cuenta los recordatorios futuros con `fireAt` dentro de los próximos 30 días.
  - Devuelve como máximo cinco próximos vencimientos.
- `GetPurchaseDetailsUseCase`:
  - Devuelve `NotFoundError` si el producto no existe.
  - Ordena las garantías por `startDate`.
  - Devuelve `receipt: null` cuando no existe adjunto de recibo.
- `ExtendProductWarrantyUseCase`:
  - Lanza `NotFoundError` si el producto no existe.
  - Calcula `startDate` como el final de la última garantía existente.
  - Para `kind: 'extended'`, exige proveedor y no permite más de una póliza.
  - Ejecuta el guardado dentro de una transacción.
- `SetReminderEnabledUseCase`:
  - Desactiva con `CancelReminderUseCase`.
  - Reactiva creando un recordatorio válido solo si `fireAt > today`.
  - Devuelve un error de aplicación cuando se intenta reactivar una fecha pasada.

### Estado efímero de UI

```ts
// src/products/presentation/stores/purchase-filters.store.ts
interface PurchaseFiltersState {
  query: string;
  categoryId: string | null;
  storeId: string | null;
  status: WarrantyStatus | "all";
}
```

```ts
// src/products/presentation/stores/purchase-form.store.ts
interface PurchaseFormStep {
  readonly source: boolean;
  readonly camera: boolean;
  readonly gallery: boolean;
  readonly reading: boolean;
  readonly form: boolean;
}
```

```ts
// src/products/presentation/stores/purchase-form-preferences.store.ts
interface PurchaseFormPreferences {
  readonly defaultWarrantyMonths: 6 | 12 | 24 | 36;
}
```

```ts
// src/shared/presentation/stores/app-ui.store.ts
interface AppUiState {
  readonly sheet: "none" | "extend" | "claim-document";
  readonly toast: string | null;
}
```

Convenciones:

- Ningún store de Zustand guarda entidades de dominio como fuente de verdad.
- Los stores son por feature; solo los overlays globales viven en `shared`.
- React Query es el dueño del estado asíncrono.
- Los componentes no conocen los casos de uso ni los adaptadores.

### Paleta de referencia

Tokens claros obligatorios:

| Token           | Valor                    |
| --------------- | ------------------------ |
| `background`    | `#F4F1EA`                |
| `surface`       | `#FFFDF8`                |
| `selected`      | `#E9E4D9`                |
| `text`          | `#1B1A17`                |
| `textSecondary` | `#6E6A60`                |
| `textStrong`    | `#4A473F`                |
| `border`        | `rgba(27, 26, 23, 0.08)` |
| `primary`       | `#22694C`                |
| `primarySoft`   | `#DCEBDF`                |
| `success`       | `#7FBF9B`                |
| `warning`       | `#E7A93F`                |
| `warningText`   | `#8A5208`                |
| `warningSoft`   | `#F6E5C4`                |
| `danger`        | `#9A3523`                |
| `dangerSoft`    | `#F2DAD3`                |
| `dangerBar`     | `#D9735E`                |

Tokens oscuros equivalentes:

| Token           | Valor                       |
| --------------- | --------------------------- |
| `background`    | `#171512`                   |
| `surface`       | `#24211C`                   |
| `selected`      | `#34302A`                   |
| `text`          | `#F4F1EA`                   |
| `textSecondary` | `#B9B3A5`                   |
| `textStrong`    | `#D8D2C4`                   |
| `border`        | `rgba(244, 241, 234, 0.08)` |
| `primary`       | `#7FBF9B`                   |
| `primarySoft`   | `#243A2E`                   |
| `success`       | `#7FBF9B`                   |
| `warning`       | `#E7A93F`                   |
| `warningText`   | `#F6E5C4`                   |
| `warningSoft`   | `#3A2F1D`                   |
| `danger`        | `#D9735E`                   |
| `dangerSoft`    | `#3A241F`                   |
| `dangerBar`     | `#D9735E`                   |

Textos de estado:

| Estado     | Etiqueta   | Primer plano | Fondo     |
| ---------- | ---------- | ------------ | --------- |
| `active`   | Vigente    | `#22694C`    | `#DCEBDF` |
| `expiring` | Por vencer | `#8A5208`    | `#F6E5C4` |
| `expired`  | Vencida    | `#9A3523`    | `#F2DAD3` |

Formato de vencimiento:

- Días negativos: `hace X d`.
- Cero días: `hoy`.
- Hasta 60 días: `en X d`.
- Más de 60 días: `en X m`, con `X = round(days / 30)`.

Formato de moneda sin decimales:

| Moneda | Prefijo | Locale  |
| ------ | ------- | ------- |
| CLP    | `$`     | `es-CL` |
| USD    | `US$`   | `en-US` |
| EUR    | `€`     | `es-ES` |
| MXN    | `MX$`   | `es-MX` |

### Datos simulados de OCR

| Tienda    | Producto       | Fecha      |  Total |
| --------- | -------------- | ---------- | -----: |
| FALABELLA | Hervidor Oster | 2026-11-18 |  34990 |
| PARIS     | Smart TV 55"   | 2026-11-12 | 429990 |
| SODIMAC   | Aspiradora     | 2026-10-30 | 119990 |

Comportamiento:

- La cámara usa siempre el primer recibo.
- La galería cicla los tres recibos.
- La lectura dura 1700 ms, igual que el prototipo.
- Los campos detectados muestran la etiqueta `DETECTADO`.
- El banner dice: `Detectamos tienda, fecha y total en el recibo. Revisa y completa el producto.`

---

## Implementation plan

1. Instalar las dependencias con `npx.cmd expo install`, cargar las fuentes en `src/app/_layout.tsx` y mantener el splash visible hasta que estén listas. Manual test: `npm run web` muestra la app sin FOUT.
2. Extender `theme.ts` con los tokens claros y oscuros, actualizar `global.css` solo para variables web y crear las primitivas compartidas (`AppButton`, `AppCard`, `AppTextInput`, `AppSegmentedControl`, `AppSwitch`, `AppSheet`, `AppToast`, `AppSkeleton`, `EmptyState`). Manual test: `npx.cmd tsc --noEmit` no añade errores.
3. Crear `DemoDatabase`, `InMemoryTransactionManager`, `FixedClock` y `SequentialIdGenerator`, con snapshot y rollback verificados por pruebas. Manual test: `npm test` finaliza con código `0`.
4. Implementar los ocho adaptadores en memoria y sembrar las categorías, tiendas, compras, garantías, recordatorios, adjuntos y ajustes demo. Manual test: la suite de infraestructura demo pasa.
5. Implementar `RegisterPurchaseUseCase`, `ListPurchaseItemsUseCase`, `GetPurchaseDetailsUseCase`, `GetWarrantyDashboardUseCase`, `ExtendProductWarrantyUseCase` y `SetReminderEnabledUseCase`, cada uno con su suite reflejada en `tests/`. Manual test: `npm test` finaliza con código `0`.
6. Crear `AppProviders` con `QueryClientProvider` configurado con `networkMode: 'always'`, los stores de Zustand y el contexto de dependencias inyectadas desde el borde. Manual test: la app arranca y muestra el Resumen con los datos demo.
7. Sustituir la navegación por custom tabs compartidas, crear las rutas delgadas y eliminar `explore.tsx` y los componentes starter sin referencias. Manual test: las cinco rutas responden y la barra muestra Resumen, Compras y Ajustes con el botón `+`.
8. Implementar el Resumen con skeletons, tarjeta de dinero protegido, barra de estados, tarjetas de métricas y próximos vencimientos. Manual test: los valores coinciden con el prototipo a `2026-11-19`.
9. Implementar Compras con búsqueda, segmento de estado, chips de categoría y tienda, contador de resultados, limpieza de filtros, tarjetas y estado vacío. Manual test: cada filtro cambia el listado y `Limpiar filtros` restaura el estado.
10. Implementar el Detalle con línea de tiempo, segmentos de cobertura, recibo o botón de adjuntar, recordatorios y acciones de eliminar y exportar. Manual test: la navegación desde Resumen y Compras abre el mismo producto.
11. Implementar las hojas de extensión y documento de reclamo, con validaciones, errores y toasts. Manual test: una póliza duplicada muestra `Solo se permite una segunda póliza por compra`.
12. Implementar el flujo de Nueva compra con origen, cámara simulada, galería simulada, lectura simulada, formulario manual, formulario detectado, validaciones y guardado. Manual test: guardar una compra navega al detalle y actualiza Resumen y Compras.
13. Implementar Ajustes con moneda, tema, meses por defecto, avisos 30/7 y acciones de datos simuladas. Manual test: cambiar a oscuro cambia toda la app sin recargar.
14. Ejecutar la verificación visual completa con Playwright, guardar las capturas en `playwright/spec-11/`, ajustar diferencias y realizar el smoke test a `360×800`. Manual test: las capturas aprobadas quedan registradas.
15. Actualizar `AGENTS.md` para documentar la nueva navegación y los comandos de verificación visual. Manual test: `npm test` y `npx.cmd tsc --noEmit` no añaden errores.

---

## Acceptance criteria

- [ ] Las dependencias se instalaron con `npx.cmd expo install`, no con `npm install <pkg>`.
- [ ] La app carga Bricolage Grotesque, Geist y Geist Mono antes de ocultar el splash.
- [ ] No queda ninguna pantalla, texto ni componente visual del starter Expo.
- [ ] Existen las rutas `/`, `/purchases`, `/purchases/new`, `/products/[id]` y `/settings`.
- [ ] La barra flotante muestra `◐ Resumen`, `≡ Compras`, `⚙ Ajustes` y un botón `+` independiente.
- [ ] `app-tabs.tsx` es compartido entre plataformas y no existe una variante web duplicada.
- [ ] La UI interna reproduce el prototipo sin bisel, Dynamic Island ni hora ficticia.
- [ ] Los ocho datos demo devuelven exactamente los valores de la tabla de esta spec.
- [ ] La fecha demo es `2026-11-19` y se restablece en cada arranque.
- [ ] Ningún componente importa un repositorio, un adaptador de infraestructura ni instancia un caso de uso.
- [ ] Los hooks de presentación consumen casos de uso inyectados y exponen estado a los componentes.
- [ ] React Query gestiona todas las consultas y mutaciones asíncronas y usa `networkMode: 'always'`.
- [ ] Zustand solo contiene filtros, formulario, paso del flujo, hojas, toast y preferencia visual de meses.
- [ ] Ninguna entidad de dominio se guarda en Zustand como fuente de verdad.
- [ ] Los seis casos de uso nuevos existen, usan dependencias nombradas y tienen suite propia bajo `tests/`.
- [ ] `RegisterPurchaseUseCase` crea tienda, producto, garantía, recordatorios y adjunto en una sola transacción.
- [ ] El `TransactionManager` en memoria revierte todos los cambios cuando la operación falla.
- [ ] El formulario admite entre 1 y 120 meses; este es un subconjunto válido de la regla de dominio 1–240.
- [ ] La búsqueda, los filtros y el orden del listado coinciden con el prototipo.
- [ ] El Resumen calcula dinero protegido, estados, vencimientos del mes y avisos de los próximos 30 días.
- [ ] El Detalle muestra la línea de tiempo con `HOY`, los segmentos de cobertura, el recibo y los avisos.
- [ ] La hoja de extensión aplica meses extra y segunda póliza con sus validaciones.
- [ ] El flujo de nueva compra reproduce origen, cámara, galería, lectura y formularios del prototipo.
- [ ] El OCR simulado dura 1700 ms y rellena tienda, fecha y precio con la etiqueta `DETECTADO`.
- [ ] El PDF, el respaldo y la restauración siguen siendo simulaciones y no escriben archivos reales.
- [ ] Los estados de carga usan skeletons que conservan el layout.
- [ ] Los errores muestran un mensaje y un botón `Reintentar`.
- [ ] La base vacía del demo muestra los estados vacíos definidos, no un crash ni una pantalla en blanco.
- [ ] El tema oscuro usa los tokens explícitos y no aplica filtros CSS de inversión.
- [ ] Todas las vistas listadas tienen captura en `playwright/spec-11/` a `402×874`:
  - Resumen claro.
  - Resumen oscuro.
  - Compras sin filtros.
  - Compras con filtro de estado.
  - Compras con categoría y tienda.
  - Compras sin resultados.
  - Ajustes claro.
  - Ajustes oscuro.
  - Detalle con recibo.
  - Detalle sin recibo.
  - Hoja de meses extra.
  - Hoja de póliza con error.
  - Hoja de documento de reclamo.
  - Origen de nueva compra.
  - Cámara simulada.
  - Galería simulada.
  - Lectura del recibo.
  - Formulario manual.
  - Formulario con datos detectados.
  - Toast visible.
- [ ] La revisión visual de esas capturas no muestra diferencias de layout, tipografía, color, texto ni espaciado respecto al prototipo.
- [ ] El smoke test a `360×800` cubre Resumen, Compras, Ajustes y Detalle sin desbordes ni solapamientos.
- [ ] `npm test` ejecuta las suites existentes y las nuevas con código `0`.
- [ ] `npx.cmd tsc --noEmit` no añade errores nuevos.
- [ ] `AGENTS.md` refleja la nueva navegación.
- [ ] No se crea ningún directorio `ios/` ni `android/`.
- [ ] No se configura EAS ni se añaden permisos de dispositivo.

---

## Decisions

- **Yes:** Tres specs en cadena. La UI demo, la persistencia real y las capacidades de dispositivo tienen riesgos y verificaciones distintas.
- **No:** Una única spec gigante. Mezclaría presentación, infraestructura y permisos en un cambio difícil de revertir.
- **Yes:** Adaptadores en memoria. Permiten usar los casos de uso y puertos reales sin tocar SQLite y se sustituyen en SPEC 12.
- **No:** Fixtures dentro de presentation. Habría obligado a los hooks a conocer datos y a reescribir la capa en la spec siguiente.
- **Yes:** Datos restablecidos en cada arranque. Garantiza capturas deterministas y evita una persistencia temporal extra.
- **No:** Conservar mutaciones demo entre sesiones. Duplicaría mecanismos de persistencia antes de conectar SQLite.
- **Yes:** Custom tabs compartidas. La barra flotante con botón independiente no es alcanzable con `NativeTabs`.
- **No:** Mantener `NativeTabs`. Obligaría a aceptar diferencias visuales frente al prototipo.
- **Yes:** Fuentes locales mediante paquetes de Expo. Reproduce la referencia en nativo y web sin depender de una red externa.
- **No:** Fuentes del sistema. Cambiaría métricas, saltos de línea y jerarquía visual.
- **Yes:** Tema oscuro con tokens explícitos. Los filtros de inversión del prototipo no son equivalentes en React Native.
- **No:** Filtro CSS global. Solo funcionaría en web e invertiría imágenes y contenido.
- **Yes:** React Query para datos asíncronos. Es el mecanismo declarado por el usuario y aísla carga, error y refresco.
- **No:** Guardar datos en Zustand. Zustand queda reservado para estado efímero de UI.
- **Yes:** `networkMode: 'always'`. Los orígenes locales no deben pausarse por el estado de red.
- **No:** Persistencia de query cache. Los datos demo se regeneran en cada arranque.
- **Yes:** Casos de uso compuestos en SPEC 11. Evitan reglas de negocio en hooks y se reutilizan con SQLite.
- **No:** Orquestar alta, extensión o recordatorios desde hooks. Rompería la dirección de dependencias.
- **Yes:** Rutas reales de Expo Router. Permiten back/forward y refresco web con rutas delgadas.
- **No:** Solo estado interno. Dificultaría compartir links y depurar pantallas.
- **Yes:** Skeletons y estados vacíos. React Query introduce estados asíncronos que el prototipo no representaba.
- **No:** Spinner centrado. Cambiaría el layout y provocaría saltos visibles.
- **Yes:** Meses 1–120. Es un subconjunto válido del dominio actual y cubre todas las opciones del prototipo.
- **No:** Permitir 0 meses como el prototipo. Contradice la invariante existente de `Warranty`.
- **Yes:** Simular cámara, OCR, PDF y respaldo. La verificación visual debe completarse antes de añadir permisos y módulos nativos.
- **No:** Implementar capacidades de dispositivo ahora. Requeriría development builds y impediría validar la UI en Expo Go.
- **Yes:** Actualizar `AGENTS.md`. La decisión de navegación cambia una instrucción explícita del proyecto.

---

## Risks

| Riesgo                                                                      | Mitigación                                                                                                                  |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| La réplica visual exacta es difícil de evaluar subjetivamente               | Lista cerrada de 20 capturas a `402×874` y comparación directa con el prototipo.                                            |
| Playwright solo verifica web                                                | El smoke a `360×800` y el typecheck cubren riesgo básico; la verificación en dispositivo se formaliza en SPEC 12 y SPEC 13. |
| React Compiler auto-memoiza componentes                                     | Mantener renders puros y no añadir memoización manual innecesaria.                                                          |
| Los adaptadores en memoria pueden acumular lógica de negocio                | Cada adaptador solo traduce estado; las reglas viven en entidades y casos de uso.                                           |
| El estado demo puede filtrarse a Zustand                                    | Los stores se limitan por contrato a estado efímero de UI.                                                                  |
| Eliminar archivos starter puede romper rutas tipadas                        | Regenerar tipos con `npx.cmd expo customize tsconfig.json` y ejecutar `npx.cmd tsc --noEmit`.                               |
| El error preexistente de `app-tabs.web.tsx` desaparece al borrar el archivo | No se declara como corrección aislada; la eliminación es consecuencia de la navegación compartida.                          |
| Fuentes con muchos pesos pueden afectar arranque                            | Cargarlas antes de ocultar el splash y dejar la app en blanco solo durante la carga.                                        |

---

## What is **not** in this spec

- SQLite y datos reales.
- Cámara, galería y OCR reales.
- Notificaciones del sistema.
- Generación o intercambio real de PDF.
- Exportación o importación real de respaldos.
- Cambios en entidades, contratos, mappers, repositorios SQLite o migraciones.
- `defaultWarrantyMonths` en `Settings`.
- Development builds, permisos y EAS.
- Pruebas en dispositivo físico.

Each one, if it lands, goes in its own spec.
