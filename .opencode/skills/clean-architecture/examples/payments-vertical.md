# Ejemplo backend: vertical de pagos

Este ejemplo resume una vertical backend completa. Sirve para entender la forma, no para copiar decisiones de negocio ni mensajes exactos. Si trabajas en frontend, combina este ejemplo con `references/frontend-workflow.md`: el dominio y la aplicación se mantienen, pero `presentation` pasa de endpoints HTTP a componentes, hooks o vistas.

## Estructura

```text
src/payments/
├── domain/
│   ├── entities/payment.entity.ts
│   └── repositories/payment.repository.ts
├── application/
│   └── use-cases/
│       ├── create-payment.use-case.ts
│       ├── find-payment-by-id.use-case.ts
│       └── find-payment-by-reference.use-case.ts
├── infrastructure/
│   └── repositories/in-memory.payment-repository.ts
└── presentation/
    ├── schemas/create-payment.schema.ts
    ├── controllers/
    │   ├── create-payment.controller.ts
    │   ├── find-payment-by-id.controller.ts
    │   └── find-payment-by-reference.controller.ts
    └── routes/payment.routes.ts
```

Pruebas espejo:

```text
tests/payments/domain/entities/payment.entity.test.ts
tests/payments/infrastructure/repositories/in-memory.payment-repository.test.ts
tests/payments/application/use-cases/create-payment.use-case.test.ts
tests/payments/application/use-cases/find-payment-by-id.use-case.test.ts
tests/payments/application/use-cases/find-payment-by-reference.use-case.test.ts
tests/payments/presentation/routes/payment.routes.test.ts
```

## Dominio

La entidad define el concepto y sus invariantes:

- Recorta y valida la referencia.
- Recorta y valida el identificador del cliente.
- Rechaza importes no finitos o menores o iguales que cero.
- Genera su identificador.
- Asigna un estado inicial.
- Asigna fechas iniciales.

El puerto expone solo lo que los casos de uso necesitan:

```ts
export interface PaymentRepository {
  create(payment: Payment): Promise<void>;
  findById(id: string): Promise<Payment | null>;
  findByReference(reference: string): Promise<Payment | null>;
}
```

No incluye listado, actualización ni borrado porque ninguna funcionalidad actual los exige.

## Aplicación

`CreatePaymentUseCase`:

1. Crea el pago con la entidad.
2. Consulta por referencia para detectar duplicados.
3. Lanza un error de conflicto si ya existe.
4. Persiste.
5. Devuelve el pago creado.

Los casos de consulta:

1. Consultan por identificador o referencia.
2. Lanzan ausencia si no hay resultado.
3. Devuelven la entidad.

Ninguno conoce Express, Zod ni la implementación en memoria.

## Infraestructura

El adaptador en memoria:

- Implementa todo el contrato.
- Indexa por identificador y referencia.
- Rechaza referencias duplicadas.
- Devuelve `null` cuando no existe.

No es una recomendación de persistencia definitiva. Para producción, considera reconstrucción de entidades, transacciones, restricciones atómicas y traducción de errores técnicos.

## Transporte

Esquema de creación:

```text
reference: cadena no vacía
amount: número finito mayor que cero
customerId: cadena no vacía
```

Endpoints:

| Método | Ruta | Resultado |
| --- | --- | --- |
| `POST` | `/payments` | `201` con el pago creado |
| `GET` | `/payments/reference/:reference` | `200` o `404` |
| `GET` | `/payments/:id` | `200` o `404` |

La ruta de referencia se declara antes que la dinámica por identificador para evitar ambigüedad en frameworks que resuelven rutas por orden.

## Composición

```text
InMemoryPaymentRepository
→ CreatePaymentUseCase, FindPaymentByIdUseCase, FindPaymentByReferenceUseCase
→ controladores
→ createPaymentsRouter
→ aplicación Express
```

El composition root es el único lugar donde aparece la clase concreta del repositorio.

## Pruebas

### Entidad

- Creación válida.
- Recorte de campos.
- Estado inicial.
- Identificador generado.
- Importes inválidos.
- Campos vacíos.

### Caso de uso de creación

- Devuelve el pago creado.
- Lanza conflicto si la referencia existe.
- No persiste cuando la validación falla.
- Usa un doble que satisface el contrato del repositorio.

### Adaptador

- Crea y recupera por identificador.
- Crea y recupera por referencia.
- Devuelve ausencia.
- Rechaza duplicados.
- Estado nuevo por prueba.

### Rutas

- Arranca la aplicación compuesta en puerto efímero.
- Ejecuta peticiones reales.
- Cubre `201`, `200`, `400`, `404` y `409`.
- Cierra conexiones y servidor.

## Decisiones que no deben copiarse ciegamente

- Estado `pending`.
- Importe como `number` sin moneda.
- UUID v4 generado por la entidad.
- Referencia sensible a mayúsculas.
- Persistencia en memoria.
- Respuesta HTTP igual a la entidad.
- No verificar que el cliente exista en otro módulo.

Cada una de esas decisiones depende del dominio y del alcance. En otro proyecto pueden ser incorrectas.

## Lecciones útiles

- El contrato mínimo es suficiente para tres casos de uso reales.
- El caso de uso no sabe cómo se guarda el pago.
- El adaptador no decide reglas de negocio.
- Las pruebas de rutas detectan errores de composición que los mocks no ven.
- La unicidad bajo concurrencia necesita una restricción atómica además de la consulta previa.
