# Mis Garantías

Aplicación multiplataforma (Android, iOS y Web) enfocada en dispositivos móviles para registrar compras, controlar la vigencia de sus garantías, almacenar recibos digitales, programar avisos antes del vencimiento, generar documentos de reclamación y respaldar toda la información de forma 100% local sin depender de servidores externos ni cuentas de usuario.

---

## De qué se trata el proyecto

Mis Garantías resuelve la pérdida de boletas, recibos y fechas límite de cobertura tras comprar un producto. Toda la información vive en el dispositivo mediante SQLite y almacenamiento local de archivos:

- **Panel de resumen (`/`)**: muestra el dinero total protegido por garantías vigentes, la distribución por estado (vigente, por vencer y vencida) y los próximos vencimientos.
- **Catálogo y detalle de compras (`/purchases`, `/products/[id]`)**: permite buscar compras, filtrarlas por estado, categoría o tienda, consultar su cobertura restante, extender garantías existentes y eliminar compras junto con sus archivos adjuntos.
- **Registro de compras con lectura de recibos (`/purchases/new`)**: soporta captura con cámara, selección desde la galería o carga manual. Al adjuntar un recibo, ejecuta reconocimiento óptico de caracteres (OCR) en el dispositivo para extraer tienda, fecha y total.
- **Recordatorios locales**: programa avisos por compra (por defecto 30 y 7 días antes del vencimiento) usando notificaciones locales en Android e iOS; en Web los recordatorios se guardan en la base local con degradación explícita al no existir notificaciones programadas persistentes en el navegador.
- **Documentos de reclamación**: genera una ficha HTML con los datos del producto, tienda, garantía y comprobante para compartirla como PDF en dispositivos móviles o imprimirla/guardarla desde el navegador en Web.
- **Ajustes y respaldos (`/settings`)**: configuración de moneda (`CLP`, `USD`, `EUR`, `MXN`), tema (`Claro`, `Oscuro`), duración de garantía por defecto, exportación e importación de respaldos en JSON (metadatos completos de entidades y ajustes) y carga de datos de ejemplo.

---

## Arquitectura

El proyecto implementa **Arquitectura Limpia (Clean Architecture)** organizada por módulos de negocio (**feature-first**) bajo `src/`, manteniendo el dominio aislado de Expo, React Native y SQLite.

### Estructura de carpetas

```text
src/
├── app/            # Rutas de Expo Router (envoltorios delgados sin lógica de negocio)
├── attachments/    # Gestión de archivos adjuntos y recibos
├── backups/        # Exportación e importación de respaldos JSON
├── categories/     # Categorías de productos (incluye semillas inmutables del sistema)
├── claims/         # Reclamaciones de garantía y presentación de documentos
├── products/       # Productos, compras, flujo de alta y lectura OCR de recibos
├── reminders/      # Recordatorios y programación de notificaciones locales
├── settings/       # Preferencias globales de la aplicación
├── stores/         # Tiendas asociadas a las compras
├── warranties/     # Garantías, métricas del panel, extensiones y documentos de reclamo
└── shared/         # Núcleo compartido (value objects, errores, SQLite, composition root, UI base)
tests/              # Pruebas unitarias y de casos de uso que replican la estructura de src/
```

### Capas por módulo

Cada módulo de negocio se divide en hasta cuatro capas siguiendo la regla de dependencia hacia adentro:

1. **Domain (`domain/`)**: entidades puras, value objects compartidos (`IsoDate`, `Money`), errores de dominio, contratos de repositorios e interfaces de servicios (`Clock`, `IdGenerator`, `FileStorage`, `NotificationScheduler`). No importa librerías de UI ni infraestructura.
2. **Application (`application/`)**: casos de uso (`RegisterPurchaseUseCase`, `GetWarrantyDashboardUseCase`, `ReadReceiptUseCase`, `GenerateClaimDocumentUseCase`, `CreateBackupUseCase`, `RestoreBackupUseCase`, entre otros), puertos de aplicación (`TransactionManager`, `ReceiptTextExtractor`, `ClaimDocumentRenderer`, `BackupFileGateway`) y servicios puros como el parser de recibos.
3. **Infrastructure (`infrastructure/`)**:
   - Repositorios sobre `expo-sqlite` (`SQLite*Repository`), mappers y transacciones (`SQLiteTransactionManager`).
   - Esquema y migraciones versionadas (`DATABASE_VERSION = 4`) en `mis-garantias.db` con `PRAGMA foreign_keys = ON`, 8 tablas (`categories`, `stores`, `products`, `warranties`, `reminders`, `claims`, `attachments`, `settings`) y triggers que protegen las categorías del sistema (`is_system`).
   - Adaptadores por plataforma resueltos mediante archivos `.ts` (Android/iOS) y `.web.ts` (Web) para almacenamiento de archivos, OCR, notificaciones, entrega de documentos de reclamo y respaldos.
   - **Composition Root** (`src/shared/infrastructure/composition/app-dependencies.ts`): `createAppDependencies()` abre una única conexión SQLite, instancia los repositorios, adaptadores y casos de uso, y expone todo mediante `AppDependenciesProvider`.
4. **Presentation (`presentation/`)**: hooks basados en TanStack React Query que consumen los casos de uso inyectados, stores de Zustand dedicados únicamente a estado efímero de interfaz (filtros, flujo de formulario, toasts y sheets) y componentes construidos sobre los primitivos y tokens de diseño en `src/shared/presentation/`.

### Navegación

- El layout raíz (`src/app/_layout.tsx`) retiene el splash screen hasta cargar las fuentes y completar `createAppDependencies()`, y aloja las rutas en un `Stack` (`expo-router/js-stack`) sin cabecera por defecto.
- Las pestañas principales (`/`, `/purchases`, `/settings`) viven en `src/app/(tabs)/_layout.tsx` mediante el `Tabs` headless de `expo-router/ui` y una barra flotante personalizada (`FloatingTabBar`).
- Las rutas de flujo completo (`/products/[id]` y `/purchases/new`) se ubican fuera del grupo `(tabs)` para apilarse sobre la barra de navegación.

---

## Tecnologías utilizadas

### Base y lenguaje

- **Expo** (`~58.1.1`, SDK 58) con Continuous Native Generation (sin carpetas `android/` o `ios/` versionadas; configuración declarativa en `app.json`).
- **React** (`19.3.0`) y **React Native** (`0.88.1`) con soporte web mediante **React Native Web** (`~0.21.4`) y **React DOM** (`19.3.0`).
- **TypeScript** (`~6.0.3`) en modo estricto (`strict: true`), con `typedRoutes` y `reactCompiler` habilitados en `app.json`.

### Navegación, estado e interfaz

- **Expo Router** (`~58.0.34`) para enrutamiento basado en archivos.
- **TanStack React Query** (`^5.108.6`) para gestión del estado asíncrono sobre SQLite (`networkMode: 'always'`) e invalidación centralizada.
- **Zustand** (`^5.1.0`) para estado transitorio de UI.
- **React Native Reanimated** (`4.7.1`), **React Native Gesture Handler** (`~3.3.0`), **React Native Safe Area Context** (`~5.11.1`), **React Native Screens** (`~4.30.1`), **Expo Image** (`~58.0.19`) y **Expo Splash Screen** (`~58.0.15`).
- **Expo Font** (`~58.0.12`) con tipografías **Bricolage Grotesque**, **Geist** y **Geist Mono**.

### Persistencia local, capacidades nativas y OCR

- **Expo SQLite** (`~58.0.18`) como base de datos relacional local (en Web utiliza WASM y requiere cabeceras COOP/COEP configuradas en `metro.config.js` y `app.json`).
- **Expo File System** (`~58.0.16`) en nativo e **IndexedDB** en Web para persistir imágenes de recibos.
- **Expo Crypto** (`~58.0.9`) para generación de identificadores UUID.
- **Expo Camera** (`~58.0.14`) y **Expo Image Picker** (`~58.0.10`) para captura y selección de comprobantes.
- **rn-mlkit-ocr** (`^0.3.1`, modelo `latin` empaquetado) para OCR local en Android e iOS, y **Tesseract.js** (`^7.0.0`, motor WASM en idioma español) para OCR local en Web.
- **Expo Notifications** (`~58.1.11`) para recordatorios locales programados en nativo.
- **Expo Print** (`~58.0.9`), **Expo Sharing** (`~58.0.24`) y **Expo Document Picker** (`~58.0.5`) para generación de PDF de reclamación e intercambio de respaldos JSON.

### Calidad y pruebas

- **Jest** (`~30.5.2`) y **jest-expo** (`~58.0.16`) con pruebas unitarias de dominio, casos de uso, mappers y repositorios usando dobles en memoria (`tests/helpers/fake-persistence.ts`).

---

## Requerimientos y pasos para levantar el proyecto

### Requerimientos previos

- **Node.js** (versión LTS compatible con React 19 y Expo SDK 58) y **npm** (el proyecto utiliza `package-lock.json`; no usar `bun`, `pnpm` ni `yarn`).
- **Para Web**: navegador moderno con soporte de `SharedArrayBuffer`, WebAssembly e IndexedDB (necesarios para `expo-sqlite` y `tesseract.js`).
- **Para Android (Development Build)**:
  - Android Studio con Android SDK configurado y un emulador o dispositivo físico con depuración USB habilitada.
  - **JDK 21** (por ejemplo, el JBR incluido en Android Studio). Versiones más recientes como JDK 25 provocan fallos en Gradle.
  - La aplicación requiere un **native dev build** (`expo run:android`), ya que incluye módulos nativos personalizados (`rn-mlkit-ocr`, `expo-camera`, `expo-print`) que no están disponibles en Expo Go.
- **Para iOS (Development Build)**:
  - macOS con Xcode, simulador de iOS o dispositivo físico configurado.

#### Notas específicas para Windows

- Si la política de ejecución de PowerShell bloquea `npx`, ejecutar `npx.cmd` o utilizar los scripts de `npm`.
- Si el repositorio está alojado en una ruta con espacios, la compilación nativa de Android (CMake/Ninja, especialmente `react-native-screens`) puede fallar. En ese caso, compilar desde una ruta sin espacios usando un directory junction (`mklink /J`).

### Instalación

1. Clonar el repositorio y acceder al directorio raíz:

```bash
git clone <url-del-repositorio>
cd mis-garantias
```

2. Instalar las dependencias con `npm`:

```bash
npm install
```

### Ejecución

- **Web**:

```bash
npm run web
```

- **Android (compilación e instalación de dev build)**:

```bash
npm run android
```

- **iOS (solo en macOS con Xcode)**:

```bash
npm run ios
```

- **Servidor Metro general**:

```bash
npm start
```

### Verificación y pruebas

- **Ejecutar la suite de pruebas**:

```bash
npm test
```

- **Ejecutar pruebas con cobertura**:

```bash
npm run test:coverage
```

- **Verificar tipos de TypeScript**:

```bash
npx tsc --noEmit
```

En Windows PowerShell, si `npx` está bloqueado:

```powershell
npx.cmd tsc --noEmit
```

- **Regenerar tipos de rutas de Expo Router** (si `.expo/types` queda desactualizado):

```bash
npx expo customize tsconfig.json
```

### Precauciones con scripts del proyecto

- No ejecutar `npm run reset-project`, ya que mueve o elimina `src/` de forma destructiva.
- `npm run lint` (`expo lint`) no tiene ESLint preinstalado en el proyecto; ejecutarlo iniciará la instalación de ESLint y modificará `package.json`.
- Para añadir nuevas dependencias compatibles con Expo SDK 58, utilizar `npx expo install <paquete>`.
