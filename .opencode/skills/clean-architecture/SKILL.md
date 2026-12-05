---
name: Clean Architecture
description: Diseña, implementa y revisa aplicaciones backend y frontend con arquitectura limpia, respetando las convenciones de directorios, nombres de archivos y responsabilidad de cada capa. Úsala para inicializar una estructura, implementar una funcionalidad vertical o auditar dependencias y pruebas.
metadata:
  opencode/autoinvoke: false
---

# Clean Architecture

Esta skill es manual: OpenCode no debe activarla por su cuenta. Se carga cuando el usuario la invoca como `@clean-architecture`.

## Objetivo

Aplicar arquitectura limpia a un módulo de aplicación, sin imponer un tipo concreto de proyecto:

- **Backend**: API HTTP, workers, servicios o bibliotecas.
- **Frontend**: interfaces web, apps móviles, vistas de escritorio o módulos de UI.
- **Fullstack**: la misma vertical puede tener partes en ambos lados.

Trabaja siempre con tres enfoques:

1. **Inicializar**: crear la estructura por funcionalidades y capas.
2. **Implementar**: añadir o modificar una funcionalidad vertical desde el dominio hacia el adaptador externo.
3. **Revisar**: auditar dependencias, ubicación de código, contratos, validación y pruebas.

## Regla de contexto

Antes de proponer o modificar archivos, lee:

1. Las instrucciones del proyecto (`AGENTS.md`, `CLAUDE.md`, `README.md` o equivalentes).
2. `references/project-conventions.md`, incluido en esta skill.
3. El manifiesto del proyecto y su configuración de lenguaje, pruebas y ejecución.
4. Una funcionalidad comparable ya existente.
5. Si la tarea es frontend, `references/frontend-workflow.md`.
6. Si la tarea es un endpoint backend, `references/http-validation-errors.md`.

Las convenciones verificables del proyecto destino tienen prioridad sobre el perfil de referencia de esta skill. Si contradicen una dependencia básica de arquitectura limpia, señálalo y pregunta antes de reorganizar o renombrar nada.

## Invariantes

- Las dependencias apuntan hacia el dominio.
- El dominio no conoce frameworks, transporte, UI, API clients, persistencia ni casos de uso.
- Los casos de uso dependen de puertos, nunca de implementaciones concretas.
- Los puertos de datos pertenecen al dominio y se implementan en infraestructura.
- En backend, los casos de uso no conocen HTTP.
- En frontend, los componentes no llaman directamente a la API ni acceden a persistencia.
- Los detalles del adaptador externo se traducen en el borde, no en el dominio ni en los casos de uso.
- Cada archivo tiene un propósito principal alineado con su directorio.
- No se crean contratos, servicios, DTO, CRUD ni carpetas por inercia.
- No se añaden métodos que la implementación no pueda cumplir.
- El cableado de clases concretas es opcional y vive en el borde del proyecto, siguiendo la convención del framework.

## Referencias

Carga solo las necesarias para la tarea:

| Tarea | Referencia obligatoria |
| --- | --- |
| Crear, mover o renombrar archivos | `references/project-conventions.md` |
| Inicializar o entender la estructura | `references/architecture.md` |
| Implementar una funcionalidad vertical | `references/vertical-workflow.md` |
| Implementar o revisar frontend | `references/frontend-workflow.md` |
| Diseñar o revisar pruebas | `references/testing-strategy.md` |
| Exponer o revisar endpoints backend | `references/http-validation-errors.md` |
| Proyecto backend con TypeScript ESM, Node, Express, Zod o Vitest | `references/typescript-node-express.md` |
| Auditar el resultado | `references/review-checklist.md` |
| Ver un ejemplo backend completo | `examples/payments-vertical.md` |

## Flujo general

1. Detecta el modo solicitado: inicializar, implementar o revisar.
2. Detecta el lado de la aplicación: backend, frontend, módulo compartido o fullstack.
3. Descubre el stack real y los comandos reales del proyecto. No asumas Node, TypeScript, Express, React, Vitest ni `npm test`.
4. Localiza una funcionalidad comparable antes de crear algo nuevo.
5. Define el contrato de la funcionalidad: entradas, salidas, invariantes, errores y criterios de aceptación.
6. Presenta la lista de archivos previstos con su ruta y responsabilidad.
7. Pregunta si hay una ambigüedad que afecte al contrato, los datos, la UI, el transporte o el alcance.
8. Implementa desde el núcleo hacia afuera, con pruebas en cada incremento.
9. Cablea implementaciones concretas solo si el proyecto necesita un borde de cableado. No exijas `app.composition.ts`.
10. Ejecuta las verificaciones disponibles del proyecto (pruebas, typecheck, lint o build).
11. Audita el resultado con `references/review-checklist.md`.

## Prohibiciones

- No copies UUID, mensajes, códigos HTTP, estados de negocio o decisiones de `examples/payments-vertical.md` sin justificarlas.
- No impongas `app.composition.ts`, `main.ts`, HTTP, Express ni un servidor. Son opciones de proyecto, no requisitos de arquitectura limpia.
- No introduzcas Express, Zod, Vitest, React, repositorios en memoria ni TypeScript en un proyecto con otro stack.
- No reorganices ni renombres archivos existentes por tu cuenta.
- No dejes métodos de contrato lanzando “no implementado”.
- No promuevas validación de transporte o de formulario a regla de dominio.
- No mezcles creación nueva con reconstrucción desde persistencia.
- No afirmes que la arquitectura es correcta solo porque el typecheck pasa; revisa también imports y responsabilidades.
- No modifiques specs, ramas ni commits salvo que el usuario lo pida; esta skill no sustituye a `spec` ni a `spec-impl`.

## Comunicación

Responde en el idioma del mensaje del usuario. Si detectas documentación desactualizada frente al código, menciona la discrepancia, pero no la corrijas sin permiso.
