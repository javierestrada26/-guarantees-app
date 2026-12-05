# Arquitectura y dirección de dependencias

## Organización

El proyecto se divide en funcionalidades verticales. Cada funcionalidad contiene sus cuatro capas:

```text
Presentation ──> Application ──> Domain
Infrastructure ───────────────> Domain

Borde de cableado ──> clases y adaptadores concretos
```

El mismo modelo sirve para backend y frontend:

```text
Backend:
  HTTP, workers o protocols externos viven en presentation.
  Base de datos y servicios externos viven en infrastructure.

Frontend:
  Componentes, hooks y vistas viven en presentation.
  API HTTP, almacenamiento local y servicios del dispositivo viven en infrastructure.
```

La organización física es por funcionalidad, no por capa global:

```text
src/users/
src/payments/
```

## Responsabilidad por capa

| Capa | Responsabilidad |
| --- | --- |
| `domain` | Conceptos, invariantes, errores del núcleo y puertos de datos. |
| `application` | Acciones del sistema: orquesta entidades y puertos. |
| `infrastructure` | Implementa los puertos con tecnología concreta: base de datos, API HTTP, almacenamiento local o servicios externos. |
| `presentation` | Traduce el mundo externo hacia aplicación y resultados hacia el mundo externo. |
| `shared` | Conceptos verdaderamente compartidos entre funcionalidades. Debe permanecer pequeño. |
| Borde de cableado | Instanciación y conexión de objetos cuando el proyecto la necesita. |

`presentation` significa cosas distintas según el lado de la aplicación:

| Lado | Presentation |
| --- | --- |
| Backend | Controladores, rutas, middleware, serialización y traducción de errores HTTP. |
| Frontend | Componentes, hooks, controladores de vista, formularios y traducción de estado hacia la UI. |

## Dependencias permitidas

| Código | Puede depender de |
| --- | --- |
| Entidad | Otras entidades y errores compartidos del dominio. |
| Puerto de datos | Entidades del mismo dominio. |
| Caso de uso | Entidades, errores del núcleo y puertos. |
| Adaptador de infraestructura | Puerto y entidades del dominio, además de su tecnología. |
| Controlador backend | Casos de aplicación y tipos del transporte. |
| Ruta backend | Controladores y middleware del transporte. |
| Controlador o hook frontend | Casos de aplicación y tipos de UI. |
| Componente frontend | Controladores, hooks o tipos de UI. |
| Borde de cableado | Todos los objetos concretos. |
| Punto de arranque | Borde de cableado o framework de arranque. |

## Dependencias prohibidas

- Entidad → aplicación, infraestructura, transporte, UI o framework.
- Puerto → infraestructura, transporte o UI.
- Caso de uso → clase concreta de infraestructura.
- Caso de uso → `Request`, `Response`, códigos HTTP, componentes o estado del framework.
- Componente frontend → cliente HTTP, repositorio o adaptador de infraestructura.
- Componente frontend → reglas de dominio.
- Repositorio → caso de uso.
- Controlador → repositorio o adaptador de infraestructura.
- Funcionalidad → detalles internos de otra funcionalidad.
- Dominio → cualquier import de un framework.

## Puertos y adaptadores

El puerto pertenece al dominio. El caso de uso declara que necesita una abstracción; la infraestructura la implementa:

```ts
// Dominio
export interface PaymentRepository {
  create(payment: Payment): Promise<void>;
  findById(id: string): Promise<Payment | null>;
}

// Aplicación
export class CreatePaymentUseCase {
  constructor(private readonly repository: PaymentRepository) {}
}

// Infraestructura
export class HttpPaymentRepository implements PaymentRepository {}
```

El ejemplo usa una propiedad de constructor solo para ilustrar la inyección; aplica siempre la convención de TypeScript del proyecto destino. En perfiles con `erasableSyntaxOnly`, declara la propiedad y asigna en el constructor.

El nombre `repository` no obliga a usar base de datos. En frontend, un `HttpUserRepository` implementa el puerto con llamadas a la API y reconstruye entidades del dominio.

## Borde de cableado

La arquitectura limpia no exige un archivo concreto llamado `app.composition.ts`.

Cada proyecto puede usar el mecanismo que mejor encaje:

| Proyecto | Borde habitual |
| --- | --- |
| Backend manual | `app.composition.ts` |
| Backend con framework | Proveedores o módulos del framework |
| React | Proveedores, contexto raíz o factoría de hooks |
| Angular | Providers de Angular |
| Vue | Plugin o `provide/inject` |
| App móvil | Contenedor o módulo de inicialización |
| Biblioteca | Configuración expuesta en su API pública |

Lo obligatorio no es el nombre del archivo, sino la dirección de dependencias:

```text
adaptador concreto
→ caso de uso
→ controlador, hook o componente
→ aplicación o framework
```

El borde de cableado, si existe, no debe contener:

- Reglas de negocio.
- Validación de transporte o de formulario.
- Traducción de errores HTTP o UI.
- Instancias escondidas dentro de entidades o casos de uso.

Si el framework ya gestiona la inyección, no crees un composition root duplicado.

## Frontend

Reglas específicas:

- El dominio puede ser el mismo que el del backend cuando ambas partes comparten un contrato.
- La UI no es el dominio. Un componente no valida invariantes de negocio.
- El estado de la interfaz pertenece a presentation; el resultado del negocio pertenece a application o domain.
- El adaptador HTTP pertenece a infrastructure y se inyecta como puerto.
- Los errores de red se traducen en presentation o infrastructure, no dentro de la entidad.
- Los datos remotos se reconstruyen como entidades antes de entrar al caso de uso o al estado de aplicación.

Flujo:

```text
UI
→ controller o hook
→ caso de uso
→ puerto
→ adaptador HTTP o local
→ API o almacenamiento
```

## Comunicación entre funcionalidades

Evita imports de una funcionalidad hacia los detalles internos de otra. Si necesitan colaborar, decide explícitamente una de estas opciones:

- Puerto de aplicación.
- Contrato público del módulo.
- Servicio de integración.
- Operación orquestada en application.

No acoples entidades internas de módulos distintos por conveniencia.

## Código compartido

`shared` debe contener solo conceptos con significado común y estable:

- Errores del núcleo.
- Value objects compartidos.
- Tipos de contrato entre contextos.

No coloques ahí utilidades de HTTP, mappers de infraestructura, helpers de UI ni utilidades genéricas.

## Errores comunes

- Declarar un contrato amplio y lanzar `not implemented` en la implementación.
- Poner validación HTTP o de formulario en entidades.
- Crear un caso de uso que devuelve códigos HTTP o estado visual.
- Instanciar un repositorio dentro de un caso de uso.
- Llamar a `fetch` o `axios` desde un componente.
- Introducir reglas de negocio en estilos, validadores de formulario o handlers de UI.
- Convertir `shared` en un depósito de utilidades.
- Duplicar la entidad de otra funcionalidad en lugar de definir una frontera.
- Crear `app.composition.ts` en un proyecto que ya tiene un mecanismo de inyección equivalente.
