# Flujo para implementar una funcionalidad vertical

Este flujo va desde el núcleo hacia afuera. Puede omitirse un paso si la funcionalidad no lo necesita, pero no debe cambiarse la dirección de dependencias.

## Paso 0 — Descubrir el proyecto

1. Lee las instrucciones del proyecto y su documentación.
2. Localiza una funcionalidad comparable.
3. Identifica runtime, lenguaje, gestor de paquetes, framework, origen de datos y pruebas.
4. Identifica los comandos reales para ejecutar pruebas, typecheck, lint o build.
5. Identifica si la tarea es backend, frontend, módulo compartido o fullstack.
6. Detecta si hay una spec aprobada que controle el alcance.
7. No apliques la plantilla sin comprobar la convención local.

## Paso 1 — Definir el contrato

Antes de crear archivos, responde:

- ¿Qué acción o consulta se añade?
- ¿Qué entra y qué sale?
- ¿Qué invariantes pertenece al dominio?
- ¿Qué datos genera el sistema?
- ¿Qué errores son significativos?
- ¿Qué fuente de datos o API se necesita?
- ¿Qué se muestra o se expone al mundo externo?
- ¿Qué queda explícitamente fuera de alcance?
- ¿Cómo se verifica el resultado?

Si no puedes responder sin inventar, pregunta al usuario.

## Paso 2 — Diseñar la lista de archivos

Presenta una tabla con:

| Ruta | Tipo | Responsabilidad |
| --- | --- | --- |
| `...` | entidad, puerto, caso de uso, adaptador, controlador, componente, hook, ruta o prueba | Objetivo concreto |

No incluyas archivos que no aporten un objetivo actual.

## Paso 3 — Implementar la entidad o value object

Crea solo si la funcionalidad introduce un concepto nuevo.

- Define invariantes.
- Normaliza datos cuando la regla pertenece al dominio.
- Genera identidad, fechas o estado inicial si el sistema los controla.
- No aceptes como entrada de creación campos controlados por el sistema, salvo decisión explícita.
- Separa la creación nueva de la reconstrucción desde persistencia cuando ambas existan.
- No importes frameworks.

Prueba: creación válida, normalización, valores iniciales y entradas inválidas.

## Paso 4 — Definir el puerto

- Declara solo las operaciones que un caso de uso actual necesita.
- Usa tipos del dominio.
- Define cómo se representa la ausencia.
- No incluya detalles de la tecnología.
- No declares métodos que la implementación no pueda cumplir.

En frontend, un puerto puede representar llamadas a API, almacenamiento local o servicios del dispositivo.

## Paso 5 — Implementar el caso de uso

- Inyecta el puerto por constructor o mediante el mecanismo del proyecto.
- Expone una acción clara, normalmente `execute`.
- Orquesta entidades y puertos.
- Lanza errores con significado de aplicación o dominio.
- No conozca HTTP, UI ni infraestructura concreta.

Para creación o actualización, un orden habitual es:

1. Crear la entidad válida.
2. Comprobar la restricción necesaria mediante el puerto.
3. Lanzar el error de negocio si procede.
4. Ejecutar la operación.
5. Devolver el resultado.

Prueba con un doble del puerto: éxito, conflicto, ausencia, entrada inválida y ausencia de escritura cuando falla.

## Paso 6 — Implementar el adaptador

- Implementa todo el contrato.
- Aísla la tecnología del dominio.
- Reconstruye entidades si el origen no conserva objetos del dominio.
- Garantiza las restricciones que el contrato declara.
- Traduce errores técnicos al error significativo acordado.
- No dejes métodos pendientes.

Prueba: ausencia, escritura y recuperación, todas las consultas del contrato, duplicados y estado aislado entre pruebas.

## Paso 7 — Elegir el adaptador externo

Elige según el lado de la aplicación:

### Backend

Cuando el exterior sea HTTP u otro protocolo:

1. Define el DTO de entrada.
2. Valida forma y tipos en el borde.
3. Decide el DTO de salida si el contrato público debe estabilizarse.
4. Crea el controlador.
5. Conecta la ruta.
6. Asigna códigos HTTP solo en la ruta.

Lee `references/http-validation-errors.md`.

### Frontend

Cuando el exterior sea una interfaz:

1. Define el DTO del formulario o del evento de UI.
2. Crea un controlador o hook que invoque el caso de uso.
3. Expone estado, carga y errores para el componente.
4. Crea el componente que renderiza y dispara eventos.
5. Registra la vista o ruta según el framework.

Lee `references/frontend-workflow.md`.

### Sin adaptador externo

Si es un módulo compartido, un paquete de dominio o una biblioteca, termina en application o infrastructure según su propósito. No crees presentation artificial.

## Paso 8 — Cablear solo si es necesario

Añade cableado únicamente si el proyecto necesita un borde explícito:

1. Instancia del adaptador.
2. Caso de uso.
3. Controlador, hook o componente.
4. Registro en la aplicación, proveedor o framework.

No exijas `app.composition.ts`. Usa el mecanismo existente del proyecto: proveedores, contexto raíz, módulos del framework o factorías.

El borde de cableado no debe acumular reglas de negocio ni validación.

## Paso 9 — Probar la vertical completa

Si la funcionalidad cruza varios adaptadores, añade una prueba de integración con el objeto real.

### Backend

- Arranca la aplicación en un entorno controlado.
- Ejecuta peticiones reales.
- Verifica estado, cuerpo y errores relevantes.
- Limpia conexiones y estado entre pruebas.

### Frontend

- Renderiza el componente o vista real.
- Usa dobles solo para el borde externo, como el cliente HTTP.
- Verifica eventos, estado, errores y render.
- Limpia estado entre pruebas.

## Paso 10 — Verificar

1. Revisa imports y dirección de dependencias.
2. Ejecuta pruebas del archivo afectado.
3. Ejecuta la suite completa.
4. Ejecuta typecheck, lint o build según el proyecto.
5. Compara el resultado con los criterios de aceptación.
6. Informa de cobertura pendiente sin inflar artificialmente la cantidad de pruebas.

## Variantes

### Consulta simple

Puede no requerir entidad nueva ni adaptador nuevo. Puede reutilizar un puerto existente con un caso de uso adicional.

### Cambio en una entidad existente

Verifica si el cambio afecta:

- Invariantes existentes.
- Contratos de datos.
- Serialización.
- Pruebas previas.

### Endpoint nuevo

Comprueba si el caso de uso ya existe antes de crear uno nuevo. Un caso de aplicación puede tener más de un adaptador de transporte.

### Vista o pantalla nueva

Comprueba si el caso de uso ya existe antes de crear uno nuevo. Una misma acción de aplicación puede tener varias vistas.

### Proyecto sin presentación externa

Omite `presentation` si no hay HTTP ni UI. La arquitectura limpia no exige un adaptador visual ni un servidor.

### Proyecto sin cableado manual

Si el framework gestiona dependencias, no crees `app.composition.ts`. Respeta su mecanismo y verifica que el dominio y application sigan siendo independientes.
