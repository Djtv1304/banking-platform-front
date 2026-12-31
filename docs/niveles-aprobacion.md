# Niveles de aprobación de crédito (BPM-I01.3)

Pantalla: **Créditos › Configuración de créditos**, pestaña **Aprobación**. Issue: #1101 (parte de #1098). Depende del
backend de #1099 y #1100; el contrato está en `Backend/docs/BPM-I01-niveles.openapi.json` de `Banking-Platform`.

El frontend no decide autorizaciones. Revisa el formato antes de enviar y muestra lo que resuelve el backend.

## Organización de la pantalla

| Pestaña | Contenido |
|---|---|
| Configuración vigente | Niveles y criterios del tipo de crédito elegido. **Programar nueva versión** abre el formulario |
| Aprobadores | Tabla de personas. Añadir, editar y quitar forman un borrador que se envía completo a aprobación |
| Historial | Versiones de niveles, criterios o aprobadores, con enlace a la solicitud |
| Simulación | Consulta al backend con la configuración aprobada; requiere `prd-consultar` |

- Cambiar entre estas cuatro pestañas conserva lo que no se ha enviado. Cambiar de categoría o de tipo de crédito lo descarta.
- **Persona** es un solo campo: se escribe para buscar y se elige un resultado. Una persona de la lista no se puede repetir.
- **Monto máximo** y **Sustento** aparecen siempre con el órgano Gerencia. Para las demás personas, solo al marcar
  **Limitar el monto que puede aprobar**, porque el contrato también admite ese tope.
- Si la última versión rige desde hoy o está programada, **Inicio de vigencia** propone el día siguiente a su inicio: el
  backend rechaza una versión que no empiece después de la última.
- Las fechas se muestran como DD/MM/AAAA y se escriben en ese orden (día, mes y año). Al backend viajan en formato ISO.

## Otras pantallas de BPM-I01

| Pantalla | Qué muestra |
|---|---|
| Refinanciamiento y reestructuración | Crédito, requisitos, propuesta comparada con el plan vigente y exigencias de aprobación. Con rol ADMIN se busca al cliente y se elige uno de sus créditos |
| Aprobaciones de crédito | Órgano que aprueba, nivel, firmas, ponderación y motivos junto al expediente. Al decidir se ve lo reunido, por ejemplo 1 de 2 firmas |
| Ficha del cliente | **Créditos y garantías** separa los créditos propios de los garantizados e incluye el número interno. **Relacionados** señala los vínculos que llevan el crédito al Consejo |

Los requisitos son informativos: los comprueba el backend al calcular la propuesta.

### Límites del contrato actual

- El backend solo permite consultar la cartera y el seguimiento a AUDITOR, CONTADOR y ADMIN. Por eso el ASESOR, que sí
  puede refinanciar, todavía escribe el número interno del crédito.
- Al registrar una refinanciación, el backend devuelve el nivel y las firmas, pero no el órgano, la ponderación ni los
  motivos. La bandeja de revisiones tampoco los trae; aparecen al registrar una decisión.

Las correcciones propuestas y los defectos ajenos a BPM-I01 están en [bpm-i01-pendientes.md](bpm-i01-pendientes.md).

## Límites de negocio

| Límite | Dónde se configura | Alcance | Valores |
|---|---|---|---|
| Rango de montos, nivel mínimo, firmas y ponderación requerida | Niveles de aprobación | Tipo de crédito, o General | Desde USD 0, sin huecos ni solapes; nivel 1–32767; firmas 1–255; ponderación hasta 32767 y no menor que las firmas |
| Subida de nivel por riesgo, garantía, vinculación, cupo u oficina | Criterios de escalamiento | Tipo de crédito, o General | Un criterio por fila; **Oficina** admite una fila por agencia |
| Nivel, ponderación (1–255), órgano y monto máximo de cada persona | Aprobadores | Toda la cooperativa | Una fila por persona |
| Tope del gerente y su sustento | Aprobadores, órgano **Gerencia** | Persona | Ambos obligatorios |

- Una versión propia del tipo de crédito **sustituye** a la General; no se suman.
- Los dos extremos de un rango son inclusivos: después de 5000 sigue 5000.01.
- Si el último rango tiene tope, los montos superiores van al Consejo de Administración.
- Firmas y ponderación son dos condiciones simultáneas. Cada persona aporta una sola firma, aunque pese más.
- Cada cambio necesita la aprobación de otra persona y conserva vigencia e historial. Quién lo pidió y con qué motivo
  consta en la solicitud enlazada desde cada versión.

## Interpretación de la ponderación

La HU pide ponderar a los aprobadores, pero no define la regla. Interpretación confirmada por eliz121 el
31/12/2026, **sujeta a la validación funcional del responsable de la HU**. Una operación queda aprobada cuando se
cumplen a la vez:

1. el número mínimo de aprobadores distintos (`aprobacionesRequeridas`), y
2. la suma mínima de sus ponderaciones (`ponderacionRequerida`). Si no se configura, bastan las firmas.

| Exigencia | Firmas recibidas | Resultado |
|---|---|---|
| 2 firmas, ponderación 2 | Una persona de peso 2 | Pendiente: falta otra persona |
| 2 firmas, ponderación 3 | Dos personas de peso 1 | Pendiente: falta ponderación |
| 2 firmas, ponderación 3 | Una persona de peso 2 y otra de peso 1 | Aprobada |

Si el responsable de la HU define otra regla, cambia primero el backend; esta pantalla solo muestra su resultado.

## Controles que se mantienen

Los aplica el backend en cada petición; ocultar una opción en la pantalla no los sustituye.

- **Segregación:** no firman quien creó la solicitud, el deudor ni un garante, y cada firma es de una persona distinta.
- **Aprobación independiente:** otra persona aprueba cada cambio de niveles, criterios o aprobadores.
- **Vigencias:** un cambio crea una versión nueva; las anteriores se conservan.
- **Aislamiento entre entidades:** el backend toma la entidad de la sesión. La pantalla no la envía ni permite elegirla.

## Precondiciones para integrar

No fusionar el PR hasta completar todas. El ambiente vigente de desarrollo en Azure es **`backend-dev2`**, al que apuntan
`develop` y las previews (`previews.vars` en `wrangler.jsonc`); no usar `backend-dev` para esta validación.

- [ ] Regla de ponderación validada por el responsable de la HU.
- [x] Migraciones de #1099/#1100 aplicadas y verificadas en `CooperativaDB`. Confirmado por eliz121 el 31/12/2026.
- [x] Backend de #1099/#1100 desplegado en `backend-dev2`. Confirmado por eliz121 el 31/12/2026.
- [x] Cuatro simulaciones integradas correctas contra `backend-dev2`. Confirmado por eliz121 el 31/12/2026.
- [ ] **Aprobadores** propuestos desde la preview del PR y aprobados en cada cooperativa, con tantos miembros del Consejo como firmas se exijan.
- [ ] Guía de QA completada en la preview del PR contra `backend-dev2`.

Hasta que haya miembros del Consejo aprobados quedan bloqueados los refinanciamientos, las reestructuraciones y los
créditos de personas sujetas a cupo o vinculadas. Desde la vigencia de la lista, quien no figura en ella no aprueba.
El procedimiento completo está en `Backend/docs/BPM-I01-despliegue.md` de `Banking-Platform`.

## Guía de QA integrado

Personas: **A** (ADMIN con `prd-condicion` y `prd-consultar`), **B** (aprueba las solicitudes de A), **N1** y **N2**
(rol APROBADOR_CREDITO), **C1** y **C2** (Consejo). Ninguna crea el crédito ni es deudor o garante. Las cifras son de ejemplo.

Cada alcance admite una sola versión por fecha de inicio: una que rige desde hoy no se corrige hasta mañana. Para los
pasos 11 a 14 usa otro tipo de crédito en cada propuesta, o una vigencia posterior y esa fecha en el simulador.

| # | Pasos | Resultado esperado |
|---|---|---|
| 1 | En **Aprobadores**, A añade con el diálogo a N1 nivel 1; N2 nivel 2; C1 y C2 nivel 3 con órgano Consejo; ponderación 1. Envía el borrador y B aprueba | La tabla muestra a las cuatro personas; en **Historial** consta la versión con fecha y enlace a la solicitud |
| 2 | En **Configuración vigente**, tipo Consumo, programar una versión de **Niveles**: fila 1 de 0 a 5000, nivel 1; fila 2 desde 5000 | Aviso de solape; no se puede enviar |
| 3 | Cambiar la fila 2 a 5000.02 | Aviso de montos sin cubrir; no se puede enviar |
| 4 | Fila 2 desde 5000.01, nivel 2, sin tope. Enviar; B aprueba | Versión vigente con su fecha |
| 5 | En **Simulación**, 8000 en Consumo | Nivel 2, motivo Rango de monto |
| 6 | Simular 5000 y 5000.01 | Nivel 1 y nivel 2 |
| 7 | Crear un crédito de consumo de 8000 en revisión manual; decide N1 | El backend lo rechaza por nivel insuficiente |
| 8 | Decide N2 | Queda aprobado |
| 9 | Simular 3000 con **Sujeta a cupo** | Consejo de Administración, motivo Sujeta a cupo |
| 10 | Registrar en la ficha del deudor el vínculo **Sujeto a cupo**, pedir 3000 y revisar el expediente | Órgano y motivos visibles; N2 no puede aprobar y C1 sí |
| 11 | Proponer 2 firmas para el nivel 2. Tras aprobarse, decide una sola persona | Votos 1 de 2; sigue en revisión |
| 12 | Con 2 firmas y ponderación requerida 3, firman dos personas de peso 1 | Votos 2 de 2, ponderación 2 de 3; sigue en revisión |
| 13 | Con 2 firmas y ponderación requerida 2, firma una sola persona de peso 2 | Votos 1 de 2, ponderación 2 de 2; sigue en revisión |
| 14 | Poner tope de 20000 al último rango y simular 20000.01 | Consejo de Administración, motivo Supera el límite de la administración |
| 15 | En el diálogo de **Aprobadores**, elegir el órgano Gerencia y dejar vacío el monto o el sustento | Ambos campos aparecen al elegir Gerencia; el diálogo indica qué falta y no añade a la persona |
| 16 | En **Criterios**, repetir Oficina con la misma agencia | Aviso de criterio repetido; no se puede enviar |
| 17 | Entrar con un rol de consulta | Ve versiones y simulador, sin formulario de propuesta |
| 18 | Con una sesión de otra cooperativa, abrir las tres categorías y simular 8000 | No aparecen versiones, personas ni resultados de la primera |
| 19 | A intenta aprobar su propia propuesta | El backend lo rechaza |
| 20 | Repetir 4 y 5 en inglés, tema oscuro y 375 px | Textos traducidos y sin desborde horizontal |
| 21 | Con ADMIN y `cre-refinanciar`, en **Refinanciamiento y reestructuración** buscar un cliente por nombre y elegir su crédito | Resumen del crédito sin escribir el número interno; no aparecen los créditos que solo garantiza |
| 22 | Calcular la propuesta y cambiar después el plazo | La propuesta anterior desaparece y hay que volver a calcular |
| 23 | Calcular, escribir el motivo, confirmar y enviar | Número de solicitud, nivel y firmas requeridas |
| 24 | Un aprobador decide esa solicitud en **Aprobaciones de crédito › Revisiones de condiciones** | Órgano, motivos, firmas y ponderación reunidas. Si con esa decisión queda aprobada, se ofrece aplicar el plan |
| 25 | Con ASESOR y `cre-refinanciar`, abrir Refinanciamiento | Pide el número interno y explica dónde obtenerlo |
| 26 | En la ficha del cliente, recorrer las pestañas a 1280 px y a 375 px | Sin barra de desplazamiento visible; la pestaña abierta queda a la vista |

Los pasos 7, 8, 10 a 13, 18, 19, 23 y 24 solo se comprueban con el backend desplegado; las pruebas automáticas de este repositorio
usan respuestas simuladas.
