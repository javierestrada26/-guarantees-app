# Validación, transporte y errores backend

Usa esta referencia cuando el adaptador externo sea HTTP u otro protocolo de servidor. Para interfaces de usuario, usa `frontend-workflow.md`.

## Dos niveles de validación

| Nivel | Pregunta | Ubicación |
| --- | --- | --- |
| Transporte | ¿El mensaje tiene la forma esperada? | Esquema en `presentation/schemas` |
| Dominio | ¿Se cumplen las invariantes del negocio? | Entidad o value object |

La validación de transporte no sustituye a la del dominio. El dominio debe seguir protegiendo sus invariantes aunque otro adaptador lo invoque.

No dupliques todas las reglas del dominio en el esquema. El borde valida forma; el núcleo valida significado.

## Pipeline HTTP habitual

```text
requerir Content-Type correcto
→ parser de JSON con límite
→ validar cuerpo con el esquema
→ controlador
→ serializar respuesta
```

Adapta este orden al framework real del proyecto.

## DTO de entrada

- Define el contrato del mensaje externo.
- Declara campos obligatorios y tipos.
- Decide el tratamiento de campos desconocidos.
- Transforma datos del transporte cuando procede.
- No acepta campos controlados por el sistema en operaciones de creación.

## DTO de salida

No siempre es necesario. Considéralo cuando:

- El contrato público deba estabilizarse.
- La entidad tenga campos que no deben exponerse.
- Existieran distintas perspectivas de lectura.
- La serialización requiera transformaciones explícitas.

Devolver la entidad completa directamente puede ser aceptable en proyectos pequeños, pero es una decisión de contrato, no un valor por defecto universal.

## Errores

El dominio y la aplicación expresan significados: validación, ausencia, conflicto, regla de negocio.

El transporte los traduce una sola vez, normalmente en un middleware global:

| Significado | HTTP habitual |
| --- | --- |
| Validación | `400` |
| Ausencia | `404` |
| Conflicto o duplicado | `409` |
| Autenticación o autorización | según el proyecto |
| Error interno | `500` sin detalles sensibles |

Reglas:

- No devuelvas stack traces al cliente.
- Registra el error interno según la práctica del proyecto.
- Si los encabezados ya se enviaron, delega el error al manejo del framework.
- Mantén un formato de respuesta consistente.
- No coloques códigos HTTP en entidades o casos de uso.

## Errores de transporte propios

Si el proyecto crece, considera separar:

- Error de entrada HTTP mal formada.
- Violación de una regla de dominio.

Reutilizar un error del dominio para indicar un fallo de parser puede mezclar significados. En un proyecto pequeño puede ser pragmático, pero no lo conviertas en dogma.

## Rutas

- Declara primero la ruta específica cuando pueda competir con una dinámica.
- Valida parámetros y query cuando afectan al contrato.
- No dejes que la función de ruta construya dependencias.
- Mantén el middleware de errores al final.
- Define el comportamiento de rutas inexistentes y métodos no permitidos.

## Concurrencia y unicidad

Comprobar la existencia antes de crear no garantiza unicidad bajo concurrencia. La restricción debe existir también en el almacenamiento:

```text
consulta previa → mejora el flujo
restricción atómica → garantiza la unicidad
```

Cuando el almacén rechace una operación duplicada, traduce ese rechazo al error significativo correspondiente. No dejes que se convierta en un error interno.

## Content-Type y límites

Decide explícitamente:

- Qué media types acepta la API.
- Si acepta variantes de JSON.
- El tamaño máximo del cuerpo.
- Qué códigos usar para cuerpo inválido, demasiado grande o codificación no soportada.

Estas decisiones pertenecen al transporte, no al dominio.

## Respuestas

- Usa códigos coherentes con el contrato.
- `201` para creación suele requerir la URL del recurso solo si esa URL existe.
- Devuelve `404` cuando el recurso no existe.
- Devuelve `409` cuando se viola una regla de unicidad.
- No inventes un formato de error distinto por endpoint.
