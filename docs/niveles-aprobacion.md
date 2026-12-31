# Niveles de aprobación de crédito (BPM-I01.3)

Pantalla: **Créditos › Configuración de créditos**, grupo **Aprobación**. Issue: #1101 (parte de #1098). Depende del
backend de #1099 y #1100; el contrato está en `Backend/docs/BPM-I01-niveles.openapi.json` de `Banking-Platform`.

El frontend no decide autorizaciones. Revisa el formato antes de enviar y muestra lo que resuelve el backend.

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

**Por validar:** la HU pide ponderar a los aprobadores, pero no define la regla. La descrita aquí es la propuesta
acordada entre frontend y backend.

## Antes de activar

1. Aplicar las migraciones de #1099/#1100 y desplegar el backend antes que esta pantalla.
2. Aprobar primero **Aprobadores**, con tantos miembros del Consejo de Administración como firmas se exijan.

Hasta que haya miembros del Consejo aprobados quedan bloqueados los refinanciamientos, las reestructuraciones y los
créditos de personas sujetas a cupo o vinculadas. Desde la vigencia de la lista, quien no figura en ella no aprueba.

## Guía de QA integrado

Personas: **A** (ADMIN con `prd-condicion` y `prd-consultar`), **B** (aprueba las solicitudes de A), **N1** y **N2**
(rol APROBADOR_CREDITO), **C1** y **C2** (Consejo). Ninguna crea el crédito ni es deudor o garante. Las cifras son de ejemplo.

| # | Pasos | Resultado esperado |
|---|---|---|
| 1 | A propone **Aprobadores**: N1 nivel 1; N2 nivel 2; C1 y C2 nivel 3 con órgano Consejo; ponderación 1. B aprueba | La versión aparece con fecha, estado Vigente y enlace a la solicitud |
| 2 | En **Niveles**, tipo Consumo: fila 1 de 0 a 5000, nivel 1; fila 2 desde 5000 | Aviso de solape; no se puede enviar |
| 3 | Cambiar la fila 2 a 5000.02 | Aviso de montos sin cubrir; no se puede enviar |
| 4 | Fila 2 desde 5000.01, nivel 2, sin tope. Enviar; B aprueba | Versión vigente con su fecha |
| 5 | **Simular** 8000 en Consumo | Nivel 2, motivo Rango de monto |
| 6 | Simular 5000 y 5000.01 | Nivel 1 y nivel 2 |
| 7 | Crear un crédito de consumo de 8000 en revisión manual; decide N1 | El backend lo rechaza por nivel insuficiente |
| 8 | Decide N2 | Queda aprobado |
| 9 | Simular 3000 con **Sujeta a cupo** | Consejo de Administración, motivo Sujeta a cupo |
| 10 | Registrar en la ficha del deudor el vínculo **Sujeto a cupo**, pedir 3000 y revisar el expediente | Órgano y motivos visibles; N2 no puede aprobar y C1 sí |
| 11 | Proponer 2 firmas para el nivel 2. Tras aprobarse, decide una sola persona | Votos 1 de 2; sigue en revisión |
| 12 | Con 2 firmas y ponderación requerida 3, firman dos personas de peso 1 | Votos 2 de 2, ponderación 2 de 3; sigue en revisión |
| 13 | Poner tope de 20000 al último rango y simular 20000.01 | Consejo de Administración, motivo Supera el límite de la administración |
| 14 | En **Aprobadores**, órgano Gerencia sin tope o sin sustento | No se puede enviar |
| 15 | En **Criterios**, repetir Oficina con la misma agencia | Aviso de criterio repetido; no se puede enviar |
| 16 | Entrar con un rol de consulta | Ve versiones y simulador, sin formulario de propuesta |
| 17 | Repetir 4 y 5 en inglés, tema oscuro y 375 px | Textos traducidos y sin desborde horizontal |

Los pasos 7, 8 y 10 a 12 solo se comprueban con el backend desplegado; las pruebas automáticas de este repositorio
usan respuestas simuladas.
