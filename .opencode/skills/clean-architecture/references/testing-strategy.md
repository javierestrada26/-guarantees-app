# Estrategia de pruebas

Prueba cada responsabilidad en su nivel. No dupliques la misma aserción en todos los niveles ni persigas cobertura por volumen.

## Descubrimiento de comandos

Antes de ejecutar nada:

1. Lee el manifiesto del proyecto.
2. Identifica el runner real.
3. Identifica los scripts disponibles.
4. Usa los comandos del proyecto destino.

No asumas Vitest, Jest, Testing Library, Playwright ni `npm test`.

## Entidades

Cubre:

- Creación válida.
- Normalización perteneciente al dominio.
- Valores iniciales y campos generados.
- Entradas vacías o límites.
- Reglas de identidad, estado o cantidad.

Evita acoplarte a detalles accidentales, como el número exacto de propiedades o la identidad interna de una fecha, salvo que formen parte del contrato.

## Casos de uso

Aísla el caso de uso de la infraestructura con un doble del puerto.

En TypeScript, un patrón útil es:

```ts
const repository = {
  create: vi.fn(),
  findById: vi.fn(),
  findByReference: vi.fn(),
} satisfies PaymentRepository;
```

Ventajas:

- `satisfies` detecta un doble incompleto.
- No requiere una factoría global de mocks.
- Permite verificar interacciones esenciales.
- El caso de uso sigue dependiendo del contrato.

Cubre:

- Resultado esperado.
- Conflicto o ausencia.
- Entrada inválida.
- Interacción necesaria con el puerto.
- Ausencia de escritura cuando la operación debe fallar.

No uses la implementación real del adaptador en la prueba unitaria del caso de uso.

## Adaptadores

Prueba el contrato, no la implementación interna:

- Ausencia.
- Escritura y recuperación.
- Todas las consultas del contrato.
- Restricciones como unicidad.
- Aislamiento entre pruebas.

En backend con base real, asegúrate de que las pruebas tienen su propia base o transacción.

En frontend con API HTTP, usa un doble del cliente HTTP para probar:

- Reconstrucción de entidades.
- Traducción de errores de red.
- Ausencia y fallos técnicos.
- Cambios en el contrato remoto.

## Backend HTTP

Para verticales backend, prueba la aplicación real:

1. Crea la aplicación desde su borde real.
2. Escucha en un puerto efímero o usa el mecanismo recomendado por el framework.
3. Ejecuta peticiones reales.
4. Verifica códigos de estado y cuerpo.
5. Cierra conexiones y servidor.

Cubre al menos:

- Éxito.
- Validación del transporte.
- Error de dominio o aplicación relevante.
- Ausencia cuando aplique.
- Composición de dependencias.

## Frontend UI

Para verticales frontend:

1. Renderiza el componente o vista real.
2. Inyecta dobles solo en el borde externo.
3. Ejecuta eventos reales de usuario cuando sea posible.
4. Verifica acciones, estado, errores y contenido visible.
5. Limpia estado, temporizadores y proveedores entre pruebas.

Niveles útiles:

| Nivel | Prueba | Doble habitual |
| --- | --- | --- |
| Dominio | Invariantes | Ninguno |
| Application | Caso de uso | Puerto |
| Infrastructure | Adaptador HTTP | Cliente HTTP |
| Presentation | Componente | Controlador o hook |
| Integración | Vertical UI | Puerto o cliente HTTP |

No pruebes una regla de dominio renderizando un componente.

## Ubicación

Las pruebas espejan la estructura del código:

```text
src/payments/application/use-cases/create-payment.use-case.ts
tests/payments/application/use-cases/create-payment.use-case.test.ts

src/users/presentation/components/register-user-form.component.tsx
tests/users/presentation/components/register-user-form.component.test.tsx
```

## Qué no conviene probar

- Detalles internos no observables del adaptador.
- Estructura exacta de objetos cuando el comportamiento observable basta.
- Mensajes exactos en capas que no los poseen.
- Frameworks de terceros.
- Cada combinación posible de un contrato repetitivo.
- Reglas de dominio a través de la UI.

## Reporte final

Indica:

- Comandos ejecutados.
- Resultado de la suite.
- Riesgos o casos relevantes sin cubrir.
- Si alguna verificación no pudo ejecutarse y por qué.
