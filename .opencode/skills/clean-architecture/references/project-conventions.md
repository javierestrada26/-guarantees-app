# Convenciones de directorios, nombres y responsabilidades

Este perfil describe la estructura común para funcionalidades verticales en aplicaciones backend, frontend o compartidas. Antes de usarlo, comprueba las convenciones del proyecto destino: las convenciones verificables del proyecto siempre tienen prioridad.

## Estructura común

Toda funcionalidad conserva las mismas capas internas:

```text
src/<feature>/
├── domain/
│   ├── entities/
│   └── repositories/
├── application/
│   └── use-cases/
├── infrastructure/
│   ├── repositories/
│   └── http/
└── presentation/
    ├── schemas/
    ├── controllers/
    ├── hooks/
    ├── components/
    └── routes/
```

No todas las funcionalidades necesitan todos los subdirectorios. Crea solo los exigidos por la tarea actual.

- Las funcionalidades se nombran en plural: `users`, `payments`, `orders`.
- Las capas se nombran en singular: `domain`, `application`, `infrastructure`, `presentation`.
- El dominio y la aplicación son iguales en backend y frontend.
- La infraestructura cambia según el origen de datos: base de datos, API HTTP, almacenamiento local o servicios del navegador.
- La presentación cambia según el adaptador externo: endpoints HTTP en backend, componentes y vistas en frontend.

## Convenciones del núcleo comunes

| Directorio | Nombre de archivo | Contenido permitido | Ejemplos |
| --- | --- | --- | --- |
| `src/<feature>/domain/entities/` | `<entidad>.entity.ts` | Entidades, invariantes, normalización, estado inicial y creación válida. Sin frameworks, UI, transporte o persistencia. | `payment.entity.ts`, `user.entity.ts` |
| `src/<feature>/domain/repositories/` | `<entidad>.repository.ts` | Puertos de datos con tipos del dominio y solo las operaciones exigidas por los casos de uso. | `payment.repository.ts`, `user.repository.ts` |
| `src/<feature>/application/use-cases/` | `<acción>.use-case.ts` | Una intención de aplicación por archivo, orquestación de entidades y puertos. | `create-payment.use-case.ts`, `load-user-by-email.use-case.ts` |
| `src/<feature>/infrastructure/repositories/` | `<tecnología>.<entidad>-repository.ts` | Implementaciones completas de los puertos. | `in-memory.payment-repository.ts`, `http.user-repository.ts` |

En frontend, `domain/repositories` no implica base de datos: representa un puerto hacia cualquier fuente de datos, incluida una API remota.

## Convenciones de presentación backend

Usa esta tabla cuando el adaptador externo sea HTTP u otro protocolo de servidor:

| Directorio | Nombre de archivo | Contenido permitido | Ejemplos |
| --- | --- | --- | --- |
| `src/<feature>/presentation/schemas/` | `<acción>.schema.ts` | Validación estructural y DTO del mensaje de entrada. | `create-payment.schema.ts` |
| `src/<feature>/presentation/controllers/` | `<acción>.controller.ts` | Adaptadores de entrada: reciben casos de uso, exponen `handle` y no conocen objetos HTTP. | `create-payment.controller.ts` |
| `src/<feature>/presentation/routes/` | `<recurso>.routes.ts` | Endpoints, middleware, códigos HTTP y serialización. | `payment.routes.ts` |
| `src/shared/domain/errors/` | Nombres descriptivos, como `domain.errors.ts` | Errores o conceptos verdaderamente compartidos. | `ValidationError`, `NotFoundError` |
| `src/server/presentation/http/` | Kebab case | Middleware y utilidades del transporte. | `validate-body.ts`, `error-handler.ts` |
| `src/server/presentation/config/` | `<tecnología>.config.ts` | Configuración del adaptador HTTP. | `express.config.ts` |
| `src/server/presentation/routes/` | `<ámbito>.routes.ts` | Rutas globales o públicas. | `public.routes.ts` |

## Convenciones de presentación frontend

Usa esta tabla cuando el adaptador externo sea una interfaz de usuario:

| Directorio | Nombre de archivo | Contenido permitido | Ejemplos |
| --- | --- | --- | --- |
| `src/<feature>/presentation/schemas/` | `<acción>.schema.ts` o `<formulario>.schema.ts` | Validación de formulario o del DTO que recibe la UI. No contiene invariantes del dominio. | `register-user.schema.ts` |
| `src/<feature>/presentation/controllers/` | `<acción>.controller.ts` | Adaptador de UI que traduce eventos y formularios a casos de uso y expone estado o resultados. | `register-user.controller.ts` |
| `src/<feature>/presentation/hooks/` | `<acción>.hook.ts` o `<uso>.hook.ts` | Envoltorio reactivo del controlador o del caso de uso cuando el framework lo requiere. | `use-register-user.hook.ts` |
| `src/<feature>/presentation/components/` | `<componente>.component.tsx` o equivalente del framework | Presentación pura, eventos hacia el controlador y render del estado. | `register-user-form.component.tsx` |
| `src/<feature>/presentation/routes/` | `<recurso>.routes.tsx` o `<recurso>.routes.ts` | Registro de vistas, rutas o pantallas según el framework. | `user.routes.tsx` |
| `src/<feature>/infrastructure/http/` | `<cliente>.client.ts` | Cliente HTTP o utilidades de red usadas por adaptadores de infraestructura. | `fetch.client.ts`, `http-client.ts` |

Los nombres pueden adaptarse al framework real del proyecto (`pages`, `views`, `stores` o `composables`), pero la responsabilidad y la dirección de dependencias no cambian.

## Archivos de borde y arranque

Estos archivos son opcionales y deben seguir la convención del proyecto:

| Archivo posible | Objetivo |
| --- | --- |
| `app.composition.ts` | Cableado manual en backend. No lo crees si el proyecto usa otro mecanismo. |
| `main.ts` o `main.tsx` | Arranque de backend o frontend. |
| `app.providers.tsx` | Proveedores de frontend, cuando el framework requiere un borde de inyección. |
| `di.ts`, `composition.ts` o equivalente | Borde de dependencias cuando el proyecto ya usa ese nombre. |
| Archivos propios del framework | Pueden asumir parte del cableado: proveedores, módulos, plugins o contenedores. |

No crees ninguno de estos archivos solo para cumplir la skill. Lo importante es que las clases concretas no se instancien dentro del dominio, los casos de uso o los componentes.

## Responsabilidad por tipo de archivo

### `<entidad>.entity.ts`

- Define el concepto del dominio y sus invariantes.
- Normaliza datos cuando la regla pertenece al dominio.
- Puede usar una factoría de creación explícita.
- No consulta datos, no conoce HTTP, UI ni infraestructura.

### `<entidad>.repository.ts`

- Declara un contrato con tipos del dominio.
- Incluye solo las operaciones que los casos de uso necesitan.
- No expone SQL, ORM, `fetch`, `axios`, mapas ni detalles de almacenamiento.
- Define una forma coherente de representar ausencias.

### `<acción>.use-case.ts`

- Representa una acción observable de la aplicación.
- Inyecta dependencias por constructor o mediante el mecanismo del proyecto.
- Expone una acción clara, normalmente `execute`.
- Orquesta entidades y puertos.
- No conoce HTTP, UI, componentes ni clases de infraestructura.
- Lanza errores con significado de aplicación o dominio.

### `<tecnología>.<entidad>-repository.ts`

- Implementa todo el contrato del dominio.
- En backend puede usar base de datos u otro almacenamiento.
- En frontend puede usar API HTTP, almacenamiento local o servicios del dispositivo.
- Convierte registros externos a entidades cuando el origen no conserva objetos del dominio.
- Traduce errores técnicos al error significativo acordado.
- No deja métodos sin implementar.

### `<acción>.schema.ts`

- Valida forma y tipos del mensaje de entrada o del formulario.
- Infiere o define un DTO.
- No repite innecesariamente todas las invariantes del dominio.
- Puede transformar datos propios del borde.

### `<acción>.controller.ts`

En backend:

- Recibe casos de uso por constructor.
- Expone `handle`.
- Traduce el DTO de transporte a la entrada de aplicación.
- No contiene reglas de negocio ni códigos HTTP.

En frontend:

- Traduce eventos y formularios a casos de uso.
- Expone estado y resultados para el componente.
- No importa la API ni el adaptador de datos.
- No formatea reglas de dominio.

### `<acción>.hook.ts`

- Envuelve el controlador o el caso de uso cuando el framework necesita un contrato reactivo.
- Sincroniza ciclo de vida, carga, error o estado con la convención del framework.
- No contiene reglas de negocio.
- No llama a la infraestructura directamente.

### `<componente>.component.tsx`

- Renderiza estado y dispara eventos hacia el controlador o hook.
- No conoce casos de uso, puertos ni clientes HTTP.
- No valida invariantes de dominio.
- No decide políticas de negocio.
- Puede aplicar estilos y detalles visuales.

### `<recurso>.routes.tsx`

- Registra vistas o pantallas según el framework.
- No instancia repositorios ni casos de uso.
- No contiene reglas de negocio.

## Pruebas

Las pruebas reproducen la estructura de `src/` y usan la extensión que corresponda al archivo probado.

| Asunto | Ruta |
| --- | --- |
| Entidad | `tests/<feature>/domain/entities/<entidad>.entity.test.ts` |
| Puerto y adaptador | `tests/<feature>/infrastructure/repositories/<tecnología>.<entidad>-repository.test.ts` |
| Caso de uso | `tests/<feature>/application/use-cases/<acción>.use-case.test.ts` |
| Rutas backend | `tests/<feature>/presentation/routes/<recurso>.routes.test.ts` |
| Componente frontend | `tests/<feature>/presentation/components/<componente>.component.test.tsx` |
| Hook o controlador frontend | `tests/<feature>/presentation/hooks/<acción>.hook.test.ts` |

Cada prueba se llama igual que el archivo probado y termina en `.test.ts` o `.test.tsx`, según el tipo. Si el proyecto usa otra convención, síguela.

## Reglas al crear archivos

1. Antes de escribir, presenta ruta, tipo de archivo y responsabilidad.
2. Usa el directorio correspondiente; no crees alternativos como `src/controllers`, `src/services` o `src/repositories` globales salvo que ya existan.
3. No crees archivos genéricos como `utils.ts`, `helpers.ts` o `index.ts` cuando el objetivo cabe en una categoría concreta.
4. No mezcles responsabilidades: un archivo tiene un propósito principal.
5. No renombres ni muevas archivos existentes sin permiso explícito.
6. No impongas `app.composition.ts` ni archivos de arranque que el proyecto no necesite.
7. Si el proyecto documenta capas con README, sigue su patrón solo donde exista; no generes documentación vacía.
8. Si el proyecto usa specs, respeta su estado y su flujo; esta skill no reemplaza ese proceso.

## Checklist de ubicación

```text
□ El directorio es el correcto.
□ El nombre sigue la convención de su categoría.
□ El archivo cumple el objetivo de esa categoría.
□ No contiene responsabilidades de otra capa.
□ Sus dependencias apuntan hacia dentro.
□ Su prueba está en la ubicación correspondiente.
□ La documentación estructural sigue siendo coherente.
□ No se creó un borde de cableado innecesario.
```
