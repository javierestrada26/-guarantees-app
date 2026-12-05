# Checklist de revisión

Usa esta lista antes de declarar terminada la tarea. Marca solo lo que hayas verificado. Algunas secciones aplican solo a backend o frontend.

## Estructura y nombres

```text
□ El directorio es el correcto.
□ El nombre sigue la convención de su categoría.
□ El archivo cumple el objetivo de esa categoría.
□ No contiene responsabilidades de otra capa.
□ No se crearon archivos o carpetas sin un objetivo actual.
□ No se renombraron ni movieron archivos sin permiso.
□ No se creó un borde de cableado innecesario.
```

## Dependencias

```text
□ El dominio no importa framework, transporte, UI, persistencia ni aplicación.
□ Los casos de uso dependen de puertos, no de implementaciones.
□ Los puertos de datos pertenecen al dominio.
□ Los adaptadores implementan todo el contrato.
□ Las clases concretas se instancian solo en el borde real del proyecto.
□ Una funcionalidad no importa detalles internos de otra.
```

## Dominio y aplicación

```text
□ La entidad protege sus invariantes.
□ La normalización está en el nivel correcto.
□ La creación nueva no acepta campos controlados por el sistema.
□ La reconstrucción desde persistencia o API está separada si es necesaria.
□ Cada caso de uso representa una intención clara.
□ El caso de uso no conoce HTTP, UI ni infraestructura.
□ Los errores tienen significado de aplicación o dominio.
```

## Backend HTTP, si aplica

```text
□ El DTO de entrada valida forma y tipos.
□ Las invariantes siguen viviendo en el dominio.
□ El controlador no contiene reglas de negocio.
□ Las rutas no instancian dependencias.
□ El middleware de errores está al final.
□ Las rutas específicas preceden a las dinámicas si puede haber ambigüedad.
□ Los códigos HTTP se asignan en el transporte.
□ El formato de respuesta es consistente.
```

## Frontend UI, si aplica

```text
□ El componente no llama a la API ni importa infraestructura.
□ El componente no contiene reglas de dominio.
□ El controlador o hook adapta la UI a los casos de uso.
□ El formulario valida forma; el dominio valida invariantes.
□ El adaptador HTTP reconstruye entidades antes de devolver resultados.
□ Los errores técnicos se traducen en el borde.
□ El estado de UI no reemplaza al modelo de dominio.
□ El cableado usa el mecanismo del framework y no duplica otro borde.
```

## Pruebas

```text
□ Cada archivo probado tiene su prueba espejo.
□ Entidades prueban invariantes y normalización.
□ Casos de uso usan dobles del puerto.
□ Adaptadores prueban el contrato completo.
□ La vertical backend o frontend prueba composición, éxito y errores relevantes.
□ No hay pruebas acopladas a detalles accidentales.
□ No hay estado compartido entre pruebas.
□ Se cerraron servidores, conexiones, temporizadores o proveedores si la prueba los abrió.
```

## Verificación ejecutada

```text
□ Se ejecutaron las pruebas del área afectada.
□ Se ejecutó la suite disponible.
□ Se ejecutó typecheck si el proyecto lo tiene.
□ Se ejecutaron lint o build solo si existen y son relevantes.
□ Si una verificación no pudo ejecutarse, se informó el motivo.
```

## Contrato y alcance

```text
□ El resultado cumple los criterios de aceptación.
□ No se implementó nada fuera del alcance pedido.
□ No se dejaron TODO ni métodos “no implementado”.
□ La documentación estructural sigue siendo coherente.
□ Se informaron riesgos relevantes, incluida la unicidad bajo concurrencia cuando aplique.
```

## Resultado

Termina con:

1. Archivos creados, modificados o eliminados.
2. Decisiones importantes tomadas.
3. Comandos ejecutados y su resultado.
4. Pendientes o riesgos, si existen.

No digas que la arquitectura es correcta solo porque una verificación pasó. Valida también los imports y la ubicación del código.
