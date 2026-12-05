# Flujo para funcionalidades frontend

Esta referencia aplica cuando el exterior de la funcionalidad es una interfaz de usuario: web, móvil o escritorio. El núcleo sigue siendo el mismo que en backend.

## Objetivo

Mantener la UI como adaptador externo:

```text
Componente
→ controlador o hook
→ caso de uso
→ puerto del dominio
→ adaptador HTTP o local
```

El flujo inverso reconstruye entidades y devuelve resultados que presentation transforma en estado visible.

## Paso 0 — Descubrir el framework

Antes de crear archivos:

1. Identifica el framework real: React, Angular, Vue, Svelte, Solid, React Native, Flutter u otro.
2. Identifica el mecanismo de inyección o composición del proyecto.
3. Identifica la librería de datos, si existe: `fetch`, `axios`, tRPC, GraphQL u otra.
4. Identifica el runner de pruebas y las utilidades de render disponibles.
5. Localiza una funcionalidad comparable.
6. Respeta los nombres de directorios existentes; no introduzcas una estructura paralela sin permiso.

No impongas React ni TypeScript en un proyecto con otro stack.

## Estructura recomendada

```text
src/<feature>/
├── domain/
│   ├── entities/<entidad>.entity.ts
│   └── repositories/<entidad>.repository.ts
├── application/
│   └── use-cases/<acción>.use-case.ts
├── infrastructure/
│   ├── http/<cliente>.client.ts
│   └── repositories/<tecnología>.<entidad>-repository.ts
└── presentation/
    ├── schemas/<formulario>.schema.ts
    ├── controllers/<acción>.controller.ts
    ├── hooks/<acción>.hook.ts
    ├── components/<componente>.component.tsx
    └── routes/<recurso>.routes.tsx
```

Crea solo lo necesario. Por ejemplo:

- Una consulta sin formulario no necesita `schemas`.
- Un proyecto sin router no necesita `routes`.
- Un componente muy simple puede llamar a un hook sin controlador separado.
- Angular puede usar `pages`; Vue puede usar `composables`; respeta el nombre existente cuando la responsabilidad sea equivalente.

## Puerto de datos

Declara el puerto con conceptos del dominio:

```ts
export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  save(user: User): Promise<void>;
}
```

Reglas:

- No expongas `fetch`, `axios`, URLs, headers ni tipos del framework.
- No declares un CRUD completo sin operaciones actuales.
- Devuelve entidades o resultados del dominio.
- Define la representación de ausencia.

## Adaptador HTTP

El adaptador pertenece a `infrastructure/repositories`:

```text
HttpUserRepository
├── usa el cliente HTTP de infrastructure/http
├── envía la petición técnica
├── valida o decodifica la respuesta externa
├── traduce errores de red
└── devuelve entidades del dominio
```

Reglas:

- El componente nunca importa este adaptador.
- El caso de uso nunca conoce el cliente HTTP.
- Los DTO remotos no cruzan hacia domain.
- La traducción de datos externos ocurre antes de devolver el resultado.
- Si el backend cambia el JSON, solo cambia este adaptador y su prueba.

## Controlador o hook

El controlador adapta la UI a application:

- Recibe el caso de uso por constructor, factoría o inyección.
- Traduce eventos y formularios a la entrada del caso de uso.
- Gestiona estado de carga, éxito y error según el framework.
- Expone acciones y estado observables.
- No contiene reglas de dominio.
- No llama al cliente HTTP.

Un hook, si existe, es el envoltorio reactivo del controlador. No conviertas el hook en el dueño de las reglas de negocio.

## Componente

El componente es presentación:

- Renderiza estado y dispara eventos.
- Aplica estilos y detalles visuales.
- No importa casos de uso, puertos ni adaptadores.
- No valida invariantes del dominio.
- No formatea reglas de negocio.
- Puede usar el esquema del formulario para validar forma.

## Formularios

Validación por niveles:

| Nivel | Pregunta | Ubicación |
| --- | --- | --- |
| Formulario | ¿El campo tiene la forma esperada? | `presentation/schemas` |
| Dominio | ¿Se cumple la regla del negocio? | `domain/entities` |

No repitas todas las invariantes del dominio en el esquema de UI. El dominio debe seguir protegiendo sus reglas aunque otro adaptador lo invoque.

## Errores y estado

El caso de uso devuelve o lanza errores con significado de aplicación o dominio. Presentation decide cómo mostrarlos:

- Convertir un error en mensaje visible.
- Convertir ausencia en estado vacío.
- Convertir conflicto en mensaje de formulario.
- Mantener carga y errores como estado de UI.

No coloques códigos HTTP en el dominio. Tampoco permitas que un error técnico de red cruce la UI sin traducirse a un resultado significativo.

## Cableado

No se exige `app.composition.ts`. Usa el mecanismo del framework:

| Framework | Opción habitual |
| --- | --- |
| React | Contexto raíz, provider o factoría de hooks |
| Angular | Providers |
| Vue | Plugin o `provide/inject` |
| Svelte/Solid | Contexto o store raíz |
| React Native / móvil | Contenedor de app o módulo de inicialización |

Reglas:

- Crea cableado solo si el proyecto lo necesita.
- No instancies adaptadores dentro de componentes.
- No guardes referencias globales mutables si el framework ofrece un mecanismo mejor.
- El borde puede ser un provider, una factoría o un módulo; el nombre sigue la convención del proyecto.

## Pruebas

### Entidad y caso de uso

- Igual que en backend.
- Usa dobles del puerto.
- No renderices componentes para probar reglas de dominio.

### Adaptador HTTP

- Prueba el contrato con un doble del cliente HTTP.
- Cubre éxito, ausencia, error técnico y reconstrucción de entidad.
- No pruebes la librería HTTP en sí.

### Controlador o hook

- Prueba acciones y estado expuesto.
- Usa un doble del caso de uso cuando el objetivo sea la adaptación de UI.
- Cubre carga, éxito y error.

### Componente

- Renderiza el componente real.
- Usa dobles solo del controlador, hook o puerto según el nivel probado.
- Verifica eventos y contenido visible relevante.
- Evita pruebas acopladas a detalles internos del framework.

### Integración

Cuando la vertical es importante:

- Renderiza componente + controlador + caso de uso con un adaptador simulado.
- Verifica el flujo completo sin llamar a la red real.
- Limpia estado y temporizadores entre pruebas.

## Errores comunes

- Llamar a la API directamente desde el componente.
- Guardar DTO remotos en el estado de la UI.
- Duplicar invariantes del dominio en validadores de formulario.
- Convertir el hook en caso de uso.
- Poner lógica de negocio en handlers de eventos.
- Instanciar el repositorio dentro de la vista.
- Crear un composition root duplicando el mecanismo del framework.
- Crear componentes que importan entidades solo para aplicar reglas de negocio.
