# SPEC 02 — Pruebas unitarias de entidades de dominio

> **Status:** Implementado
> **Depends on:** SPEC 01
> **Date:** 2026-12-04
> **Objective:** Configurar Jest con `jest-expo` y añadir pruebas unitarias para las ocho entidades de dominio en una estructura `tests/` que refleje su ubicación en `src/`.

---

## Scope

**In:**

- Instalar `jest-expo`, `jest` y `@types/jest` como dependencias de desarrollo con `npx.cmd expo install jest-expo jest @types/jest --dev`.
- Configurar Jest directamente en `package.json` con el preset `jest-expo`.
- Limitar el descubrimiento de pruebas a `<rootDir>/tests/**/*.test.ts`.
- Limitar la cobertura a las entidades de dominio con `collectCoverageFrom`.
- Añadir los scripts:
  - `npm test`: ejecuta toda la suite una vez.
  - `npm run test:watch`: ejecuta Jest en modo watch.
  - `npm run test:coverage`: genera cobertura sin umbrales bloqueantes.
- Añadir los tipos de Jest a `tsconfig.json`.
- Ignorar el directorio generado `coverage/` en `.gitignore`.
- Crear exactamente estas ocho suites:

| Entidad origen                                         | Suite                                                         |
| ------------------------------------------------------ | ------------------------------------------------------------- |
| `src/categories/domain/entities/category.entity.ts`    | `tests/categories/domain/entities/category.entity.test.ts`    |
| `src/stores/domain/entities/store.entity.ts`           | `tests/stores/domain/entities/store.entity.test.ts`           |
| `src/products/domain/entities/product.entity.ts`       | `tests/products/domain/entities/product.entity.test.ts`       |
| `src/warranties/domain/entities/warranty.entity.ts`    | `tests/warranties/domain/entities/warranty.entity.test.ts`    |
| `src/reminders/domain/entities/reminder.entity.ts`     | `tests/reminders/domain/entities/reminder.entity.test.ts`     |
| `src/claims/domain/entities/claim.entity.ts`           | `tests/claims/domain/entities/claim.entity.test.ts`           |
| `src/attachments/domain/entities/attachment.entity.ts` | `tests/attachments/domain/entities/attachment.entity.test.ts` |
| `src/settings/domain/entities/settings.entity.ts`      | `tests/settings/domain/entities/settings.entity.test.ts`      |

- Probar en cada entidad sus funciones exportadas, casos válidos, invariantes, valores límite, normalización e inmutabilidad.
- Mantener los fixtures y builders de datos dentro de cada suite.

**Out of scope (for future specs):**

- Suites independientes para `IsoDate`, `Money` o las clases de error.
- Modificaciones de las entidades o de cualquier otro archivo bajo `src/`.
- Corrección de defectos de dominio encontrados durante las pruebas.
- Pruebas de UI, integración, persistencia o end-to-end.
- GitHub Actions o cualquier otra configuración de CI.
- Umbrales mínimos de cobertura.
- Helpers compartidos bajo `tests/helpers/` o `tests/shared/`.
- Un archivo `jest.config.js` independiente.

---

## Data model

Esta funcionalidad no introduce ni modifica estructuras de datos de producción.

Las suites reutilizan las interfaces y funciones de SPEC 01. Los datos base se construyen mediante funciones locales dentro de cada archivo de prueba.

No existe persistencia, versionado de fixtures ni estado compartido entre suites.

---

## Implementation plan

1. Instalar las dependencias de Jest, configurar `package.json`, `tsconfig.json` y `.gitignore`, y crear la primera prueba válida de `Category`. Verificar la ejecución con la suite de `Category`.
2. Completar `tests/categories/domain/entities/category.entity.test.ts` con nombres vacíos, colores inválidos, duraciones decimales o fuera de `1–240`, valores límite y las cuatro categorías semilla.
3. Crear `tests/stores/domain/entities/store.entity.test.ts` para creación, normalización de textos, validación del nombre, actualizaciones parciales, borrado de opcionales e inmutabilidad.
4. Crear las pruebas de creación de `Product`: nombre y categoría, fecha de compra, importe, moneda y normalización de campos opcionales.
5. Completar `tests/products/domain/entities/product.entity.test.ts` con actualizaciones parciales, conservación y borrado de `purchasePrice`, campos inmutables y preservación del objeto original.
6. Crear las pruebas de creación de `Warranty`: cálculo de `endDate`, fin de mes, duración `1–240`, fechas inválidas e inicio anterior a la compra.
7. Completar `tests/warranties/domain/entities/warranty.entity.test.ts` con estados `active`, `expiring` y `expired`, límites del umbral, actualización y recálculo de `endDate`.
8. Crear las pruebas de `Reminder`: cálculo de `fireAt`, offsets positivos enteros y transiciones `cancelReminder` y `markReminderAsSent`.
9. Completar `tests/reminders/domain/entities/reminder.entity.test.ts` con `buildWarrantyRemindersPlan`, exclusión de `fireAt <= today`, conservación del orden y validación de offsets.
10. Crear `tests/claims/domain/entities/claim.entity.test.ts` para apertura con garantía vigente, rechazo de garantías expiradas, estados finales, `resolvedAt`, limpieza de resolución e inmutabilidad.
11. Crear `tests/attachments/domain/entities/attachment.entity.test.ts` para dueños permitidos, `ownerId`, MIME admitidos, tamaños límite y errores de validación.
12. Crear `tests/settings/domain/entities/settings.entity.test.ts` para valores por defecto, monedas y temas, offsets, umbral de expiración, copia defensiva del array y actualizaciones parciales.

---

## Acceptance criteria

- [x] Existen exactamente las ocho suites definidas y sus rutas reflejan `src/` sin incluir el segmento `src/`.
- [x] `package.json` contiene el preset `jest-expo` y los scripts `test`, `test:watch` y `test:coverage`.
- [x] `npm test` descubre las ocho suites y finaliza con código `0`.
- [x] Todas las funciones públicas exportadas por las ocho entidades tienen al menos una prueba directa.
- [x] Las validaciones comprueban el tipo `DomainValidationError` y, cuando está definido, su campo `field`.
- [x] Las pruebas de actualización comprueban que el objeto original no se muta.
- [x] `Warranty` queda probada en los límites de duración, cambio de mes, relación con la compra y los tres estados derivados.
- [x] `Reminder` queda probado con fechas pasadas, presentes y futuras en la planificación.
- [x] `Claim` queda probado tanto para `resolved` como para `rejected`, incluyendo la exigencia de `resolvedAt`.
- [x] `Attachment` acepta exactamente `1` byte y `10_485_760` bytes como límites válidos, y rechaza los valores fuera de contrato.
- [x] `Settings` permite una lista vacía de offsets y comprueba que `reminderOffsetsDays` se copia defensivamente.
- [x] `npm run test:coverage` genera el informe sin aplicar un porcentaje mínimo.
- [x] `coverage/` está ignorado por Git.
- [x] `npx.cmd tsc --noEmit` no introduce errores nuevos respecto al error preexistente documentado en `app-tabs.web.tsx`.
- [x] Ningún archivo bajo `src/` se modifica.
- [x] No se añaden workflows de CI ni helpers compartidos de pruebas.

---

## Decisions

- **Yes:** Jest con `jest-expo`. Es la configuración documentada por Expo y permite reutilizarla posteriormente para pruebas de React Native.
- **No:** Vitest. Evita mantener una configuración de ejecución independiente para esta primera infraestructura de pruebas.
- **Yes:** Configuración dentro de `package.json`. Reduce el número de archivos nuevos.
- **Yes:** Directorio `tests/` en el root y rutas reflejadas sin `src/`. Mantiene una correspondencia directa con cada entidad.
- **Yes:** Sufijo `.entity.test.ts`. Hace reconocibles tanto el archivo probado como su naturaleza.
- **Yes:** Fixtures locales en cada suite. Evita acoplamiento mediante helpers compartidos prematuros.
- **No:** Suites independientes para value objects y errores. Su comportamiento solo se ejercita indirectamente desde las entidades.
- **Yes:** Cobertura informativa sin umbral. La primera entrega no bloquea el desarrollo por un porcentaje arbitrario.
- **No:** Integración continua. La automatización se limita a scripts npm locales.
- **No:** Modificar entidades para resolver discrepancias. Cualquier defecto encontrado se documenta y su corrección se trata aparte.
- **No:** Ajustar una prueba para ocultar una divergencia respecto a SPEC 01.

---

## Risks

| Risk                                                                                 | Mitigación                                                                                            |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Una prueba revela un defecto existente en una entidad                                | No modificar dominio ni debilitar la prueba; detener esa parte y documentar la discrepancia.          |
| Añadir los tipos globales de Jest afecta al typecheck existente                      | Ejecutar `npx.cmd tsc --noEmit` y comparar con el único error preexistente documentado.               |
| La cobertura indirecta de value objects da una falsa sensación de cobertura completa | Limitar explícitamente esta spec a entidades y dejar suites específicas para una spec futura.         |
| La duplicación de fixtures aumenta el mantenimiento                                  | Mantener builders pequeños y locales; introducir helpers solo cuando exista una necesidad demostrada. |

---

## What is **not** in this spec

- Cambios en entidades, value objects o reglas de negocio.
- Pruebas fuera de las ocho entidades.
- Cobertura mínima obligatoria.
- Integración continua.
- Pruebas de componentes, casos de uso o infraestructura.
- Corrección del error preexistente de `app-tabs.web.tsx`.

Each one of those, if it lands, goes in its own spec.
