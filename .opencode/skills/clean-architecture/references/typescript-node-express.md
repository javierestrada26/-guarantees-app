# Perfil backend: TypeScript ESM, Node, Express, Zod y Vitest

Carga esta referencia solo cuando la tarea sea backend y el proyecto realmente use este stack. No lo impongas en proyectos frontend ni en otros runtimes.

## TypeScript

Configuración habitual del perfil:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "strict": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "erasableSyntaxOnly": true
  }
}
```

Consecuencias:

- Los imports relativos usan extensión `.ts`.
- Las importaciones usadas solo como tipo usan `import type`.
- No uses enums ni namespaces en tiempo de ejecución cuando `erasableSyntaxOnly` esté activo.
- Modela uniones a partir de tuplas `as const`.
- Declara propiedades explícitamente y asigna en el constructor; evita parameter properties.
- El typecheck real suele ejecutarse con `tsc --noEmit` o con el script del proyecto.

## Node

- Un runtime moderno puede ejecutar TypeScript directamente, pero comprueba la versión y los scripts reales.
- Usa `crypto.randomUUID()` solo si el proyecto ya usa UUID y el runtime lo soporta.
- En Windows con PowerShell bloqueando `npm.ps1` o `npx.ps1`, los comandos pueden necesitar `npm.cmd` y `npx.cmd`; usa siempre el comando que funcione en el entorno actual.

## Express

Patrón de aplicación:

```text
composition root crea adaptadores, casos de uso, controladores y routers
createExpressApp(router) configura Express
main.ts escucha en un puerto
```

Recomendaciones:

- Deshabilita headers de framework cuando sea posible, como `x-powered-by`.
- Configura parser y límites en el borde.
- Coloca el middleware de errores al final.
- Ten en cuenta cómo Express 5 propaga errores asíncronos.
- Declara rutas específicas antes que dinámicas cuando pueda haber ambigüedad.
- Cierra conexiones al probar el servidor.

## Zod

- Usa un esquema por operación de transporte.
- Inferir el tipo de entrada desde el esquema mantiene DTO y validación alineados.
- No conviertas Zod en la fuente de todas las reglas del dominio.
- Decide el tratamiento de campos desconocidos.
- Devuelve mensajes de forma consistente con la API del proyecto.

## Vitest

- Importa `describe`, `test`, `expect`, `vi` y hooks desde `vitest`; no asumas variables globales.
- Configura el entorno según el runner del proyecto.
- Usa `satisfies Contract` para dobles de puertos.
- Usa instancias nuevas por prueba para evitar contaminación.
- Cierra servidores y conexiones en `afterAll` o equivalente.

## Pruebas HTTP con Node

Un patrón común:

```text
app = createApp()
server = app.listen(0)
await listening
fetch http://127.0.0.1:<puerto>
server.closeAllConnections()
await server.close()
```

Esto valida la composición real sin añadir dependencias de prueba.

## Errores comunes en este perfil

- Olvidar `.ts` en imports relativos con NodeNext.
- Importar una clase cuando solo se usa como tipo.
- Usar enums con `erasableSyntaxOnly`.
- Usar parameter properties cuando el perfil no las admite.
- Asumir `npm test` sin leer el manifiesto.
- Dejar conexiones abiertas tras las pruebas HTTP.
- Exponer errores de Zod directamente cuando la API tiene un formato de error establecido.
