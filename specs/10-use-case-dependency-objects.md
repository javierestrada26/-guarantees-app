# SPEC 10 — Dependencias nombradas en casos de uso

> **Status:** Implementado
> **Depends on:** SPEC 09
> **Date:** 2026-12-07
> **Objective:** Sustituir los parámetros posicionales de los 44 casos de uso por un objeto de dependencias desestructurable y actualizar sus 44 suites sin cambiar el comportamiento.

---

## Why this spec exists

SPEC 07, SPEC 08 y SPEC 09 establecieron constructores con parámetros posicionales. Esa forma obliga a mantener un orden implícito y a tocar cada punto de instanciación cuando se añade o reordena una dependencia. Un objeto con propiedades nombradas hace el contrato explícito y permite escalar los casos de uso sin depender de la posición de cada puerto.

---

## Scope

**In:**

- Cambiar el constructor de los 44 casos de uso existentes para que reciba un único objeto de dependencias.
- Exportar una interface de dependencias por caso de uso, en el mismo archivo de la clase:
  - Categorías: `CreateCategoryUseCase`, `UpdateCategoryUseCase`, `DeleteCategoryUseCase`, `GetCategoryByIdUseCase`, `ListCategoriesUseCase`.
  - Tiendas: `CreateStoreUseCase`, `UpdateStoreUseCase`, `DeleteStoreUseCase`, `GetStoreByIdUseCase`, `ListStoresUseCase`.
  - Productos: `CreateProductUseCase`, `UpdateProductUseCase`, `DeleteProductUseCase`, `GetProductByIdUseCase`, `ListProductsUseCase`, `ListProductsByCategoryUseCase`, `ListProductsByStoreUseCase`.
  - Garantías: `CreateWarrantyUseCase`, `UpdateWarrantyUseCase`, `DeleteWarrantyUseCase`, `GetWarrantyByIdUseCase`, `ListWarrantiesUseCase`, `ListWarrantiesByProductUseCase`.
  - Recordatorios: `ScheduleWarrantyRemindersUseCase`, `CancelReminderUseCase`, `MarkReminderAsSentUseCase`, `DeleteReminderUseCase`, `GetReminderByIdUseCase`, `ListRemindersUseCase`, `ListRemindersByWarrantyUseCase`.
  - Reclamaciones: `OpenClaimUseCase`, `UpdateClaimStatusUseCase`, `DeleteClaimUseCase`, `GetClaimByIdUseCase`, `ListClaimsUseCase`, `ListClaimsByWarrantyUseCase`.
  - Adjuntos: `CreateAttachmentUseCase`, `UpdateAttachmentUseCase`, `DeleteAttachmentUseCase`, `GetAttachmentByIdUseCase`, `ListAttachmentsUseCase`, `ListAttachmentsByOwnerUseCase`.
  - Configuración: `GetSettingsUseCase`, `UpdateSettingsUseCase`.
- Nombrar cada interface como `<NombreDeLaClase>Dependencies`; por ejemplo, `CreateProductUseCaseDependencies`.
- Declarar todas las propiedades de la interface como `readonly` y obligatorias.
- Conservar como nombres de propiedades exactamente los nombres de los parámetros actuales; por ejemplo, `productRepository`, `clock` o `idGenerator`.
- Desestructurar las dependencias directamente en el parámetro del constructor.
- Conservar las propiedades privadas de cada clase y sus asignaciones en el cuerpo del constructor.
- Mantener exactamente las dependencias declaradas por SPEC 07, SPEC 08 y SPEC 09; ninguna interface incluye puertos que su caso de uso no use.
- Migrar las 160 instanciaciones de las 44 suites a objetos literales con dependencias nombradas.
- Usar propiedades abreviadas cuando el nombre local del doble coincida con el nombre del puerto, y mapeo explícito cuando no coincida, como `{ productRepository: repository }`.
- Dejar sin cambios los casos de prueba, los dobles, las aserciones y el comportamiento verificado por cada suite.

**Out of scope (for future specs):**

- Cambiar los argumentos de los métodos `execute`.
- Renombrar clases, puertos, repositorios o propiedades privadas.
- Añadir, quitar u ordenar dependencias de un caso de uso.
- Convertir las propiedades privadas en parameter properties (`constructor(private readonly ...)`).
- Crear archivos separados para las interfaces de dependencias.
- Crear un contenedor de inyección de dependencias, composition root o factorías compartidas.
- Crear barrel exports (`index.ts`).
- Añadir pruebas específicas de constructores o suites nuevas.
- Mantener compatibilidad con la instanciación posicional mediante sobrecargas.
- Modificar entidades, contratos de repositorio, errores, mappers, repositorios, migraciones, pantallas o configuración de Jest.
- Actualizar el contenido de SPEC 07, SPEC 08 o SPEC 09.
- Corregir el error preexistente de `app-tabs.web.tsx`.

---

## Data model

Esta spec no introduce ni modifica entidades de dominio, entradas ni salidas de `execute`. Solo cambia la forma del contrato de dependencias de la capa de aplicación.

### Contrato de dependencias

```ts
// src/products/application/use-cases/create-product.use-case.ts
export interface CreateProductUseCaseDependencies {
  readonly productRepository: ProductRepository;
  readonly categoryRepository: CategoryRepository;
  readonly storeRepository: StoreRepository;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
}
```

```ts
// Firma resultante de CreateProductUseCase
constructor({
  productRepository,
  categoryRepository,
  storeRepository,
  clock,
  idGenerator,
}: CreateProductUseCaseDependencies) {
  // Asignaciones a las propiedades privadas existentes.
}
```

Convenciones:

- Una interface por caso de uso, exportada desde el mismo archivo de la clase.
- Nombre exacto `<NombreDeLaClase>Dependencies`.
- Propiedades `readonly`, obligatorias y con el mismo nombre del parámetro posicional actual.
- Ninguna interface compartile entre casos de uso.
- Ninguna dependencia opcional ni valor por defecto.
- Las dependencias de cada caso de uso siguen siendo las documentadas en SPEC 07, SPEC 08 y SPEC 09.
- Los métodos `execute` conservan sus entradas y salidas actuales.

### Instanciación en pruebas

```ts
// Nombres locales coincidentes: propiedad abreviada.
const useCase = new CreateProductUseCase({
  productRepository,
  categoryRepository,
  storeRepository,
  clock,
  idGenerator,
});
```

```ts
// Nombre local distinto: mapeo explícito.
const useCase = new GetProductByIdUseCase({
  productRepository: repository,
});
```

Las suites no necesitan importar las interfaces de dependencias: TypeScript infiere el tipo del objeto desde el constructor.

---

## Implementation plan

1. Migrar `GetCategoryByIdUseCase`, `ListCategoriesUseCase` y `UpdateCategoryUseCase` con sus interfaces y sus tres suites.
2. Migrar `CreateCategoryUseCase` con su interface y su suite. Manual test: `npm test` finaliza con código `0`.
3. Migrar `DeleteCategoryUseCase` con su interface y su suite.
4. Migrar `GetStoreByIdUseCase`, `ListStoresUseCase` y `UpdateStoreUseCase` con sus interfaces y sus tres suites.
5. Migrar `CreateStoreUseCase` con su interface y su suite.
6. Migrar `DeleteStoreUseCase` con su interface y su suite. Manual test: `npm test` finaliza con código `0`.
7. Migrar las cuatro consultas de productos con sus interfaces y sus cuatro suites.
8. Migrar `CreateProductUseCase` con su interface y su suite.
9. Migrar `UpdateProductUseCase` con su interface y su suite.
10. Migrar `DeleteProductUseCase` con su interface y su suite. Manual test: `npm test` finaliza con código `0`.
11. Migrar las tres consultas de garantías con sus interfaces y sus tres suites.
12. Migrar `CreateWarrantyUseCase` con su interface y su suite.
13. Migrar `UpdateWarrantyUseCase` con su interface y su suite.
14. Migrar `DeleteWarrantyUseCase` con su interface y su suite. Manual test: `npm test` finaliza con código `0`.
15. Migrar las tres consultas de recordatorios con sus interfaces y sus tres suites.
16. Migrar `CancelReminderUseCase`, `MarkReminderAsSentUseCase` y `DeleteReminderUseCase` con sus interfaces y sus tres suites.
17. Migrar `ScheduleWarrantyRemindersUseCase` con su interface y su suite. Manual test: `npm test` finaliza con código `0`.
18. Migrar las tres consultas de reclamaciones con sus interfaces y sus tres suites.
19. Migrar `OpenClaimUseCase` con su interface y su suite.
20. Migrar `UpdateClaimStatusUseCase` con su interface y su suite.
21. Migrar `DeleteClaimUseCase` con su interface y su suite. Manual test: `npm test` finaliza con código `0`.
22. Migrar las tres consultas de adjuntos y `DeleteAttachmentUseCase` con sus interfaces y sus cuatro suites.
23. Migrar `CreateAttachmentUseCase` y `UpdateAttachmentUseCase` con sus interfaces y sus dos suites.
24. Migrar `GetSettingsUseCase` y `UpdateSettingsUseCase` con sus interfaces y sus dos suites. Manual test: `npm test` ejecuta las 70 suites existentes con código `0` y `npx.cmd tsc --noEmit` no añade errores nuevos.

---

## Acceptance criteria

- [x] Los 44 casos de uso listados en el alcance tienen un constructor con un único objeto de dependencias como parámetro.
- [x] Ningún constructor de caso de uso conserva parámetros posicionales ni admite la forma anterior.
- [x] Existen las 44 interfaces `<NombreDeLaClase>Dependencies`, una por caso de uso.
- [x] Cada interface está exportada desde el mismo archivo de su caso de uso.
- [x] Todas las propiedades de las interfaces son `readonly` y obligatorias.
- [x] Los nombres de las propiedades coinciden con los parámetros actuales de cada constructor.
- [x] Ninguna interface incluye una dependencia que su caso de uso no use.
- [x] Cada constructor desestructurará sus dependencias directamente en el parámetro.
- [x] Cada clase conserva sus propiedades privadas y las asignaciones en el cuerpo del constructor.
- [x] Ningún método `execute` cambia su firma, sus entradas ni sus salidas.
- [x] Las 160 instanciaciones de las 44 suites usan objetos literales con dependencias nombradas.
- [x] Las propiedades abreviadas se usan solo cuando el nombre local coincide con el nombre de la propiedad.
- [x] Los casos de prueba, dobles y aserciones de las suites permanecen sin cambios.
- [x] No se añaden suites nuevas ni pruebas específicas de constructores.
- [x] No existe ningún contenedor de dependencias, composition root, factoría compartida ni barrel export.
- [x] `npm test` ejecuta las 70 suites existentes con código `0`.
- [x] `npx.cmd tsc --noEmit` no añade errores nuevos respecto al error preexistente de `app-tabs.web.tsx`.
- [x] No se modifica ningún archivo fuera de los 44 casos de uso y sus 44 suites.
- [x] SPEC 07, SPEC 08 y SPEC 09 permanecen sin cambios.

---

## Decisions

- **Yes:** Objeto de dependencias nombradas. Hace explícito el contrato y permite añadir dependencias futuras sin depender del orden de parámetros.
- **No:** Mantener parámetros posicionales. Escalar obligaría a tocar cada llamada y a depender de un orden implícito.
- **No:** Sobrecarga compatible con ambas formas. Duplicaría el contrato y dejaría vivo el estilo que se quiere sustituir.
- **Yes:** Una interface exportada por caso de uso. Expresa exactamente las dependencias de esa intención sin archivos adicionales.
- **No:** Tipo inline en el constructor. Duplicaría una firma larga y ofrecería menos claridad de contrato.
- **No:** Contenedor común con todas las dependencias. Permitiría inyectar puertos que el caso de uso no necesita.
- **Yes:** Desestructuración en el parámetro. Muestra las dependencias en la firma y conserva asignaciones explícitas.
- **No:** Desestructuración en el cuerpo. Añadiría una línea y ocultaría el contrato en la implementación.
- **Yes:** Propiedades `readonly` y obligatorias. Todos los casos de uso actuales necesitan sus dependencias para funcionar.
- **No:** Dependencias opcionales o con valores por defecto. Ninguna regla actual las necesita.
- **Yes:** Conservar los nombres de parámetros actuales. Reduce el cambio a la forma del constructor, sin renombres.
- **Yes:** Asignaciones explícitas a propiedades privadas. Mantiene el estilo de SPEC 07, SPEC 08 y SPEC 09.
- **No:** Parameter properties. Cambiaría el estilo de la clase sin aportar valor a esta refactorización.
- **Yes:** Migrar solo las 160 instanciaciones de pruebas. Las suites ya verifican el comportamiento y las interacciones.
- **No:** Añadir pruebas de constructor. Duplicaría comprobaciones que las aserciones actuales de interacción ya cubren.
- **No:** Factorías compartidas de dobles. Ampliaría el alcance más allá del cambio estructural solicitado.
- **Yes:** No actualizar SPEC 07–09. Quedan como histórico; SPEC 10 define la convención que las sustituye.
- **Yes:** Verificación final con `npm test` y `npx.cmd tsc --noEmit`. Son las puertas de calidad existentes del proyecto.

---

## Risks

| Risk                                                                      | Mitigation                                                                                                              |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Dos dependencias con tipos compatibles pueden intercambiarse sin error TS | Los nombres de propiedades y las aserciones de interacción de cada suite detectan un cableado incorrecto.               |
| La migración toca 88 archivos de una vez                                  | Ejecutarla por módulos e intención, con `npm test` verde al cierre de cada módulo.                                      |
| El cambio de constructor rompe llamadas externas                          | No existen instanciaciones fuera de las suites; el futuro composition root deberá usar el contrato nombrado de SPEC 10. |
| Una interface puede quedarse desincronizada de su clase                   | Vivir en el mismo archivo y contener solo las dependencias del caso de uso, verificadas por `npx.cmd tsc --noEmit`.     |

---

## What is **not** in this spec

- Cambios en los métodos `execute`.
- Nuevas dependencias, dependencias opcionales o renombres de puertos.
- Contenedores DI, composition root o factorías compartidas.
- Suites nuevas o pruebas específicas de constructores.
- Compatibilidad con la instanciación posicional.
- Cambios en dominio, infraestructura, UI o configuración de Jest.
- Actualizaciones a SPEC 07, SPEC 08 o SPEC 09.

Each one of those, if it lands, goes in its own spec.
