# SPEC 13 — Capacidades reales del dispositivo

> **Status:** Aprobado
> **Depends on:** SPEC 12
> **Date:** 2026-12-07
> **Objective:** Conectar cámara, galería, OCR local, almacenamiento de archivos, notificaciones, PDF y respaldos reales manteniendo la arquitectura limpia y la interfaz ya aprobada.

---

## Why this spec exists

SPEC 12 deja la app funcionando con datos reales en SQLite, pero cámara, OCR, archivos, notificaciones, PDF y respaldo siguen siendo simulaciones. Estas capacidades dependen de permisos, módulos nativos y efectos externos que no pueden participar en el rollback de la base de datos, por lo que se implementan como puertos de aplicación con adaptadores de infraestructura y una verificación específica en dispositivo.

---

## Scope

**In:**

- Instalar con `npx.cmd expo install`:
  - `expo-camera`.
  - `expo-image-picker`.
  - `expo-file-system`.
  - `expo-document-picker`.
  - `expo-print`.
  - `expo-sharing`.
  - `expo-notifications`.
  - `rn-mlkit-ocr`.
  - `tesseract.js`.
- Configurar `app.json` con plugins y permisos:
  - `expo-camera` con mensaje de permiso de cámara.
  - `expo-image-picker` con mensaje de permiso de fotos.
  - `rn-mlkit-ocr` con `ocrModels: ['latin']` y `ocrUseBundled: true`.
  - `expo-notifications` sin solicitar `SCHEDULE_EXACT_ALARM`.
- Implementar `FileStorage` como puerto de dominio en `src/attachments/domain/services/file-storage.ts`.
- Implementar adaptadores de almacenamiento:
  - `expo-file-system` en Android e iOS.
  - IndexedDB en web.
- Implementar visor de cámara integrado con `expo-camera`:
  - Conservar el encuadre y el botón de captura del prototipo.
  - Pedir permiso antes de mostrar el visor.
  - Mostrar un estado de permiso denegado con acción para reintentar.
- Implementar galería real con `expo-image-picker`.
- Implementar OCR:
  - Puerto `ReceiptTextExtractor` en `src/products/application/ports/receipt-text-extractor.ts`.
  - Adaptador ML Kit Latin para Android e iOS.
  - Adaptador Tesseract.js para web.
  - Parser puro de recibos.
  - Caso de uso `ReadReceiptUseCase`.
- Implementar notificaciones locales:
  - Puerto `NotificationScheduler` en `src/reminders/domain/services/notification-scheduler.ts`.
  - Adaptador `expo-notifications` para Android e iOS.
  - Degradación explícita en web.
  - Actualización de `ScheduleWarrantyRemindersUseCase`.
  - Actualización de `SetReminderEnabledUseCase`.
  - Configuración del handler de notificaciones en primer plano.
- Implementar limpieza de archivos al eliminar una compra:
  - `DeletePurchaseWithFilesUseCase`.
  - Borrado de base transaccional.
  - Borrado de archivos como mejor esfuerzo después del commit.
- Implementar PDF real:
  - `GenerateClaimDocumentUseCase`.
  - Puerto `ClaimDocumentRenderer`.
  - Adaptador `expo-print` + `expo-sharing` en nativo.
  - Alternativa de impresión del navegador en web.
- Implementar respaldos reales:
  - Nuevo módulo `src/backups`.
  - Puerto `BackupFileGateway`.
  - `CreateBackupUseCase`.
  - `RestoreBackupUseCase`.
  - Documento versionado `BackupDocumentV1`.
  - Exportación con `expo-sharing` o descarga web.
  - Importación con `expo-document-picker` o selector de archivos web.
  - Confirmación antes de restaurar.
- Sustituir las simulaciones de SPEC 11 y SPEC 12 por estas integraciones.
- Añadir pruebas unitarias para:
  - Parser de recibos.
  - `ReadReceiptUseCase`.
  - Resultados de notificaciones con un doble de `NotificationScheduler`.
  - Validación y restauración de `BackupDocumentV1`.
- Verificar en web con Playwright.
- Verificar en Android e iOS con development build y checklist manual.

**Out of scope (for future specs):**

- OCR en la nube.
- Envío de imágenes a servicios externos.
- Push notifications.
- Notificaciones remotas.
- Respaldo con archivos físicos en ZIP.
- Sincronización en la nube.
- Supabase.
- Autenticación.
- EAS.
- Publicación en tiendas.
- Nuevas entidades de dominio.
- Nuevas migraciones.
- Reclamaciones editables desde la UI.
- Edición de compras ya creadas.
- Pruebas de cámara con hardware real dentro de Jest.
- Crear `ios/` o `android/`.

---

## Data model

### Archivos

```ts
// src/attachments/domain/services/file-storage.ts
interface StoredFile {
  readonly fileUri: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
}

interface SaveFileInput {
  readonly sourceUri: string;
  readonly fileName: string;
  readonly mimeType: string;
}

interface FileStorage {
  save(input: SaveFileInput): Promise<StoredFile>;
  remove(fileUri: string): Promise<void>;
  exists(fileUri: string): Promise<boolean>;
}
```

Reglas:

- El adaptador nativo copia la imagen al directorio de documentos de la app.
- El adaptador web guarda el Blob en IndexedDB y devuelve un URI interno `web-file://<id>`.
- Ninguna entidad conoce la implementación.
- Un archivo que ya no existe devuelve `exists: false`; no lanza error.

### OCR

```ts
// src/products/application/ports/receipt-text-extractor.ts
interface ReceiptText {
  readonly text: string;
}

interface ReceiptTextExtractor {
  extract(imageUri: string): Promise<ReceiptText>;
}
```

```ts
// src/products/application/services/receipt-parser.ts
interface ReceiptData {
  readonly storeName?: string;
  readonly purchaseDate?: IsoDate;
  readonly total?: Money;
}
```

Reglas del parser:

- Acepta fechas:
  - `YYYY-MM-DD`.
  - `DD/MM/YYYY`.
  - `DD-MM-YYYY`.
- Detecta el total buscando:
  - `TOTAL`.
  - `Total`.
  - `TOTAL:`.
  - La última cantidad monetaria de la última línea si no existe etiqueta.
- Convierte el total a `Money` con la moneda de `Settings`.
- Devuelve `undefined` en los campos que no pueda leer.
- No lanza error por datos incompletos.
- Tiene suite con al menos:
  - Recibo FALABELLA con total `34990`.
  - Recibo PARIS con total `429990`.
  - Recibo SODIMAC con total `119990`.
  - Recibo sin fecha.
  - Recibo sin total.
  - Texto vacío.

```ts
// src/products/application/use-cases/read-receipt.use-case.ts
interface ReadReceiptResult {
  readonly receiptData: ReceiptData;
  readonly rawText: string;
}
```

Reglas:

- Extrae el texto con el puerto.
- Parsea el texto con el parser.
- Devuelve siempre `ReadReceiptResult`, aunque todos los campos sean `undefined`.
- Traduce un error del extractor a un error de aplicación `ReceiptReadingError`.
- No guarda el archivo ni crea entidades.

### Notificaciones

```ts
// src/reminders/domain/services/notification-scheduler.ts
interface ReminderNotificationInput {
  readonly fireAt: IsoDate;
  readonly productName: string;
  readonly storeName: string | null;
  readonly warrantyEndDate: IsoDate;
}

interface NotificationScheduler {
  requestPermission(): Promise<boolean>;
  schedule(input: ReminderNotificationInput): Promise<string>;
  cancel(notificationId: string): Promise<void>;
}
```

```ts
// Resultado extendido de recordatorios
interface ScheduledReminderResult {
  readonly reminder: Reminder;
  readonly notificationScheduled: boolean;
}
```

Reglas:

- `notificationId` es opaco para el dominio; solo se persiste.
- Una fecha pasada nunca se programa.
- Si el permiso está denegado:
  - El recordatorio se guarda.
  - `notificationId` queda sin asignar.
  - `notificationScheduled` es `false`.
- Si la programación falla:
  - El recordatorio se guarda.
  - `notificationId` queda sin asignar.
  - `notificationScheduled` es `false`.
  - El error técnico no cruza a la UI sin traducirse.
- Al cancelar un recordatorio con `notificationId`, se cancela primero la notificación y después se guarda el cambio en base.
- Si la cancelación externa falla, el cambio de estado se aplica y la UI muestra un aviso de que la notificación podría seguir programada.

Web:

- Si el navegador no soporta notificaciones programadas persistentes, el recordatorio se guarda y `notificationScheduled` es `false`.
- La UI informa: `Recordatorio guardado sin notificación del sistema`.
- No se simula una notificación exitosa.

### Eliminación con archivos

```ts
// src/products/application/use-cases/delete-purchase-with-files.use-case.ts
interface DeletePurchaseResult {
  readonly deleted: boolean;
  readonly failedFiles: number;
}
```

Reglas:

- Ejecuta `DeleteProductUseCase` en una transacción.
- Después del commit, elimina los archivos de los adjuntos eliminados.
- Un fallo de archivo no revierte el borrado en base.
- Devuelve `failedFiles`.
- La UI muestra:
  - `Compra eliminada` cuando `failedFiles === 0`.
  - `Compra eliminada, pero no pudimos borrar X archivos` cuando `failedFiles > 0`.

### PDF

```ts
// src/warranties/application/use-cases/generate-claim-document.use-case.ts
interface ClaimDocument {
  readonly fileName: string;
  readonly html: string;
  readonly generatedAt: IsoDate;
}
```

Reglas:

- Devuelve `NotFoundError` si el producto no existe.
- Incluye:
  - Producto.
  - Tienda.
  - Fecha de compra.
  - Precio.
  - Fecha de fin de garantía.
  - Estado.
  - Cobertura total.
  - Nombre del adjunto de recibo si existe.
- No incluye imágenes físicas en el documento; muestra el nombre del anexo.
- El HTML usa la misma jerarquía visual que la hoja del prototipo.
- El puerto `ClaimDocumentRenderer` recibe `ClaimDocument` y devuelve la acción de compartir o imprimir según plataforma.

### Respaldo

```ts
// src/backups/application/use-cases/create-backup.use-case.ts
interface BackupDocumentV1 {
  readonly version: 1;
  readonly exportedAt: IsoDate;
  readonly categories: readonly Category[];
  readonly stores: readonly Store[];
  readonly products: readonly Product[];
  readonly warranties: readonly Warranty[];
  readonly reminders: readonly Reminder[];
  readonly claims: readonly Claim[];
  readonly attachments: readonly Attachment[];
  readonly settings: Settings;
}
```

```ts
// src/backups/application/ports/backup-file-gateway.ts
interface BackupFileGateway {
  save(document: BackupDocumentV1): Promise<void>;
  load(): Promise<BackupDocumentV1 | null>;
}
```

Reglas de exportación:

- Recolecta todas las entidades y ajustes desde los puertos.
- Serializa a JSON con indentación 2.
- Usa nombre `garantias-respaldo-<YYYY-MM-DD>.json`.
- No incluye archivos físicos.
- Devuelve la cantidad de compras incluidas.

Reglas de importación:

- Pide confirmación antes de ejecutarse.
- Valida `version === 1`.
- Reconstruye cada entidad con su factoría canónica.
- Rechaza el documento si alguna entidad es inválida.
- Reemplaza todos los datos actuales en una transacción.
- Conserva los IDs originales.
- Conserva los `fileUri` originales.
- No exige que los archivos existan; los adjuntos cuya URI no exista se muestran como no disponibles.
- Devuelve la cantidad de compras restauradas.
- Un archivo vacío, un JSON inválido o una versión distinta muestran `Archivo JSON no válido`.

---

## Implementation plan

1. Instalar los módulos, actualizar `app.json` y validar la configuración con `npx.cmd expo-doctor`. Manual test: el proyecto sigue arrancando en web.
2. Implementar `FileStorage` nativo y web, inyectarlo en el composition root y cubrir el contrato con dobles en las pruebas de casos de uso. Manual test: una imagen de galería queda disponible tras recargar en web.
3. Sustituir la cámara simulada por `expo-camera`, mantener el encuadre del prototipo y gestionar permisos denegados. Manual test: en Android se abre el visor tras aceptar el permiso.
4. Sustituir la galería simulada por `expo-image-picker` y guardar la imagen elegida con `FileStorage`. Manual test: una imagen elegida persiste tras recargar.
5. Implementar los adaptadores `ReceiptTextExtractor`, el parser y `ReadReceiptUseCase`, con sus suites. Manual test: el recibo fixture de web rellena tienda, fecha y total.
6. Conectar el flujo de nueva compra al OCR real, conservando el formulario parcial cuando falten datos. Manual test: un recibo sin total abre el formulario con tienda y fecha y muestra el aviso definido.
7. Implementar `NotificationScheduler`, actualizar los casos de uso de recordatorios y configurar el handler en primer plano. Manual test: `npm test` finaliza con código `0`.
8. Implementar `DeletePurchaseWithFilesUseCase` y conectar la eliminación confirmada de SPEC 12. Manual test: al eliminar una compra con recibo, el registro desaparece y el archivo deja de existir.
9. Implementar `GenerateClaimDocumentUseCase`, el adaptador de PDF nativo y la alternativa web, y conectar la hoja del documento. Manual test: en Android aparece el sheet de compartir con un PDF válido.
10. Crear el módulo `backups`, sus puertos, casos de uso y adaptadores de archivo, con suite de restauración usando dobles. Manual test: `npm test` finaliza con código `0`.
11. Sustituir los botones simulados de respaldo por `CreateBackupUseCase` y `RestoreBackupUseCase`, con confirmación de restauración. Manual test: exportar y restaurar el mismo JSON reproduce los datos.
12. Ejecutar la verificación web con Playwright y guardar los artefactos en `playwright/spec-13/`. Manual test: OCR, PDF y respaldo quedan registrados.
13. Generar development builds con `npx.cmd expo run:android` y `npx.cmd expo run:ios`, completar los checklists nativos y actualizar `AGENTS.md` si cambia algún flujo documentado. Manual test: `npm test` y `npx.cmd tsc --noEmit` no añaden errores.

---

## Acceptance criteria

- [ ] Todas las dependencias se instalaron con `npx.cmd expo install`.
- [ ] `app.json` incluye los plugins de cámara, galería y OCR.
- [ ] `app.json` no solicita `SCHEDULE_EXACT_ALARM`.
- [ ] No se crean directorios `ios/` ni `android/`.
- [ ] El visor de cámara usa `expo-camera` y conserva el encuadre y botón del prototipo.
- [ ] El permiso de cámara se solicita antes de mostrar el visor.
- [ ] Si el permiso de cámara se deniega, la UI muestra el estado de rechazo con opción de reintentar.
- [ ] La galería usa `expo-image-picker`.
- [ ] Una imagen capturada o elegida se guarda mediante `FileStorage`.
- [ ] El recibo guardado persiste tras recargar la app.
- [ ] `FileStorage` nativo copia los archivos al directorio de documentos de la app.
- [ ] `FileStorage` web usa IndexedDB y no depende de Blob URLs temporales.
- [ ] Android e iOS usan ML Kit Latin para OCR.
- [ ] Web usa Tesseract.js para OCR.
- [ ] Ninguna imagen se envía a un servicio externo.
- [ ] El parser detecta tienda, fecha y total en los tres recibos fixture.
- [ ] El parser devuelve `undefined` en lugar de inventar datos ausentes.
- [ ] `ReadReceiptUseCase` traduce los errores del extractor a `ReceiptReadingError`.
- [ ] Un OCR parcial abre el formulario con los campos detectados.
- [ ] El banner parcial dice: `No pudimos leer todo el recibo; completa los datos`.
- [ ] Un OCR fallido nunca impide el ingreso manual.
- [ ] La lectura en curso conserva la pantalla y la animación del prototipo.
- [ ] `NotificationScheduler` existe como puerto de dominio.
- [ ] El adaptador usa `expo-notifications` en Android e iOS.
- [ ] La app configura el handler de notificaciones en primer plano.
- [ ] Un recordatorio futuro con permiso concedido recibe `notificationId`.
- [ ] Un recordatorio con permiso denegado se guarda sin `notificationId`.
- [ ] Un recordatorio con permiso denegado informa que no se programó la notificación del sistema.
- [ ] Cancelar un recordatorio cancela la notificación asociada.
- [ ] Si la cancelación externa falla, el estado se actualiza y la UI informa el riesgo.
- [ ] Web no afirma tener notificaciones programadas cuando el navegador no las soporta.
- [ ] `DeletePurchaseWithFilesUseCase` borra la base y después los archivos.
- [ ] Un fallo de borrado de archivo no revierte el borrado en base.
- [ ] La UI informa la cantidad de archivos que no se pudieron borrar.
- [ ] `GenerateClaimDocumentUseCase` produce el documento con producto, tienda, fechas, precio, estado y cobertura.
- [ ] Android e iOS generan un PDF con `expo-print`.
- [ ] Android e iOS comparten el PDF con `expo-sharing`.
- [ ] Web abre la alternativa de impresión del navegador.
- [ ] El PDF no envía datos a un servicio externo.
- [ ] `BackupDocumentV1` incluye categorías, tiendas, productos, garantías, recordatorios, reclamaciones, adjuntos y ajustes.
- [ ] `BackupDocumentV1` usa `version: 1`.
- [ ] El respaldo no incluye archivos físicos.
- [ ] Exportar un respaldo produce un archivo JSON descargable o compartible según plataforma.
- [ ] Restaurar pide confirmación.
- [ ] Restaurar valida todas las entidades con sus factorías.
- [ ] Un documento con versión distinta de 1 es rechazado.
- [ ] Un JSON inválido muestra `Archivo JSON no válido`.
- [ ] Restaurar reemplaza los datos en una transacción.
- [ ] Restaurar conserva los IDs originales.
- [ ] Un adjunto restaurado cuyo archivo no existe se muestra como no disponible.
- [ ] Ningún componente importa `expo-camera`, `expo-image-picker`, `expo-notifications`, `expo-print`, `expo-sharing`, `rn-mlkit-ocr` ni `tesseract.js`.
- [ ] Ningún caso de uso importa un adaptador concreto.
- [ ] Los adaptadores se inyectan desde el composition root.
- [ ] Existen suites para parser, `ReadReceiptUseCase`, notificaciones y respaldo.
- [ ] `npm test` ejecuta todas las suites con código `0`.
- [ ] `npx.cmd tsc --noEmit` no añade errores nuevos.
- [ ] Playwright verifica en web:
  - Cámara con permiso simulado o estado de rechazo.
  - Galería con recibo fixture.
  - OCR con datos detectados.
  - Formulario parcial con recibo incompleto.
  - Alternativa de impresión del PDF.
  - Exportación de respaldo.
  - Importación de respaldo.
  - Notificación no simulada como exitosa.
- [ ] Los artefactos de Playwright quedan en `playwright/spec-13/`.
- [ ] El checklist manual de Android queda completado:
  - Permiso de cámara.
  - Captura con visor integrado.
  - Permiso de fotos.
  - Selección desde galería.
  - OCR local.
  - Persistencia del recibo.
  - Permiso de notificaciones.
  - Programación y cancelación de una notificación en un dispositivo de prueba.
  - Generación y compartir PDF.
  - Exportar respaldo.
  - Importar respaldo.
- [ ] El checklist manual de iOS queda completado con los mismos pasos.
- [ ] Ambos checklists usan development builds generados con `npx.cmd expo run:android` y `npx.cmd expo run:ios`.
- [ ] No se configura EAS.

---

## Decisions

- **Yes:** OCR local con ML Kit y Tesseract. Cumple el requisito multiplataforma sin credenciales ni coste.
- **No:** OCR en la nube. Introduce privacidad, backend, claves y latencia fuera del alcance.
- **Yes:** `rn-mlkit-ocr`. Expone un plugin de Expo, acepta URIs locales y se limita al modelo Latin.
- **No:** `@infinitered/react-native-mlkit-text-recognition` sin validación previa. El plugin elegido se ajusta directamente al flujo Expo.
- **Yes:** Tesseract.js en web. Es la alternativa local equivalente para el navegador.
- **No:** Ejecutar ML Kit en web. El módulo nativo no está disponible allí.
- **Yes:** Visor integrado con `expo-camera`. Conserva la pantalla y la interacción del prototipo.
- **No:** Abrir la cámara del sistema. Cambiaría la UI y perdería el encuadre propio.
- **Yes:** `FileStorage` como puerto. Aísla URIs nativas e IndexedDB del dominio y los casos de uso.
- **No:** Guardar rutas absolutas en reglas de negocio. La ruta es un detalle del adaptador.
- **Yes:** Borrar archivos después del commit. Los sistemas de archivos no participan en transacciones SQLite.
- **No:** Incluir archivos en la transacción. Un rollback de base no puede recuperar un archivo ya borrado.
- **Yes:** Resultado con `failedFiles`. Permite informar el fallo sin mentir sobre la eliminación.
- **Yes:** `NotificationScheduler` como puerto. El dominio no debe conocer `expo-notifications`.
- **No:** Llamar a `expo-notifications` desde un hook. Duplicaría lógica y rompería pruebas.
- **Yes:** Guardar recordatorios aunque falle la notificación. El aviso dentro de la app sigue siendo útil.
- **No:** Rechazar el guardado por permisos. Castigaría al usuario con pérdida de datos.
- **Yes:** Informar explícitamente cuando no hay notificación del sistema. Evita creer que el aviso llegará.
- **No:** Simular notificaciones en web. Sería indistinguible de un funcionamiento real inexistente.
- **Yes:** PDF generado localmente. No requiere red y mantiene los datos en el dispositivo.
- **No:** Servicio externo de documentos. Añade privacidad y dependencias innecesarias.
- **Yes:** Respaldo JSON de metadatos. Es portable, validable y suficiente para restaurar la base.
- **No:** ZIP con archivos físicos. Multiplica el tamaño y exige empaquetado y descompresión adicionales.
- **Yes:** Conservar `fileUri` en el respaldo. Permite restaurar en el mismo dispositivo.
- **No:** Excluir adjuntos. Perdería la asociación entre compras y recibos.
- **Yes:** Mostrar adjuntos no disponibles cuando el archivo no exista. La UI no debe fingir que un archivo ausente está guardado.
- **Yes:** Development builds. Cámara, ML Kit y notificaciones requieren módulos nativos fuera de Expo Go.
- **No:** EAS. La verificación local con `expo run` es suficiente para este alcance.
- **Yes:** No solicitar `SCHEDULE_EXACT_ALARM`. Los avisos de garantía no requieren exactitud al segundo y se evita una restricción sensible de Android.
- **No:** Push notifications. El producto necesita avisos locales, no campañas ni servicios remotos.

---

## Risks

| Riesgo                                                               | Mitigación                                                                                                                       |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `rn-mlkit-ocr` puede no ser compatible con Expo SDK 58 o RN 0.88     | Validar con `npx.cmd expo-doctor` y development build antes de continuar; el fallback es el formulario manual, nunca un bloqueo. |
| La calidad del OCR varía por recibo                                  | Parser tolerante, resultado parcial y formulario manual siempre disponible.                                                      |
| El modelo Latin puede no leer recibos con otros alfabetos            | Documentado como alcance explícito; el usuario puede ingresar los datos a mano.                                                  |
| `expo-camera` puede comportarse distinto en web                      | Verificación Playwright y estado de rechazo explícito.                                                                           |
| iOS puede mostrar la cámara en orientación diferente                 | Checklist manual en dispositivo y ajustes de estilo solo en presentación.                                                        |
| Android puede limitar notificaciones exactas                         | Se usan triggers de calendario no exactos y no se solicita `SCHEDULE_EXACT_ALARM`.                                               |
| El permiso de notificaciones puede cambiar tras la primera concesión | Se consulta antes de cada operación relevante y se degrada con mensaje explícito.                                                |
| `expo-print` no ofrece el mismo flujo en web                         | La alternativa de impresión del navegador se define como comportamiento aceptado.                                                |
| IndexedDB puede estar bloqueado en navegadores privados              | `FileStorage` devuelve error de aplicación y la UI permite continuar sin recibo.                                                 |
| Un respaldo restaurado en otro dispositivo no encuentra los archivos | Los adjuntos se muestran como no disponibles mediante `exists`.                                                                  |
| La programación de notificaciones no es observable en segundos       | Checklist con dispositivo de prueba y avance de fecha controlado; además hay pruebas unitarias del puerto.                       |
| Los efectos externos no tienen rollback                              | Estrategia de compensación documentada: base primero, archivos y notificaciones después, con resultado explícito.                |

---

## What is **not** in this spec

- OCR en la nube.
- Push notifications.
- Respaldo con archivos físicos.
- Sincronización entre dispositivos.
- Supabase, autenticación o backend remoto.
- EAS y publicación en tiendas.
- Nuevas entidades o migraciones.
- Edición de compras o reclamaciones.
- Pruebas de hardware dentro de Jest.
- Directorios `ios/` o `android/`.

Each one, if it lands, goes in its own spec.
