# Caja · Series de billetes en el mismo envío (CAJ-10)

Rama `feat/frontend-caja-series-en-el-acto`, basada en `develop` en `ab73475`. Contrato de referencia: backend `feat/caja-series-en-el-acto` en `4b028b1` (`Backend/docs/CAJ-10-series-en-el-acto.md`, `Backend/contract/caja.json` y `Backend/contract/creditos.json`) y, para el aporte, `feat/caja-prevalidacion-aporte-series` en `13050b5` (prevalidación `Aporte_Certificado`, `seriesRegistradas` y `seriesPendientes`). La rama también adapta la apertura de la ventanilla a `fix/e104-asignacion-caja-institucional` en `11b1eedb` (ver [Apertura de la ventanilla y asignaciones](#apertura-de-la-ventanilla-y-asignaciones-e1-04)).

## ⚠️ La política de series no debe activarse todavía

**No activar `CAJ_SERIES_DENOMINACIONES` en ninguna agencia hasta completar, en este orden:**

1. Integrar y desplegar el backend de la prevalidación del aporte (`feat/caja-prevalidacion-aporte-series`).
   - Está publicada en `13050b5`, pero todavía no está integrada en `develop` ni desplegada.
   - Un backend sin ese cambio responde `400 DATOS_INVALIDOS` a `tipo: "Aporte_Certificado"`, así que **este frontend no puede registrar aportes contra un backend anterior**.
   - El backend debe desplegarse antes o junto con el frontend.
2. Desplegar este frontend.
3. Confirmar en Azure la migración `202612141900_caj10_series_ingresos` (huella `81F3BA72`) y el billete activo de cada denominación de la política.
4. Hacer QA en la agencia piloto: depósito, aporte y cobro de crédito con y sin series, una aprobación monetaria y un reintento.

Hasta entonces, sin política vigente, ningún ingreso pide series y todo funciona como antes.

## Comportamiento

- **Dónde se piden.** La prevalidación devuelve `denominacionesConSerie`: con `tipo: "Deposito"` para el depósito y con `tipo: "Aporte_Certificado"` para el aporte (E7-10). La confirmación pide una serie por cada billete de esas denominaciones.
  - Depósito, aporte y cobro de crédito comparten el formulario, la sección de series (`SeccionSeries`), la validación (`revisarSeries`) y los mensajes.
  - El frontend no fija ninguna denominación: el piloto de $100 y cualquier otra política se tratan igual.
- **Validación antes de confirmar.**
  - Una serie por billete, de 1 a 20 letras o números.
  - Se normalizan a mayúsculas y no se pueden repetir, sin distinguir mayúsculas, tampoco entre denominaciones.
  - «Confirmar» queda deshabilitado mientras falte, sobre o se repita alguna.
- **Envío.** Las series viajan en `piezas` dentro de `POST /caja/jornadas/{id}/depositos` o `/aportes`, una pieza por denominación con `cantidadDeclarada` igual a la cantidad del desglose.
  - Nunca se envían a la prevalidación, cuyo esquema las rechazaría.
  - Sin denominaciones con serie no se envía `piezas`, y la huella idempotente no cambia.
- **Sin política vigente.** No aparece ningún campo ni se envía `piezas`: el comportamiento es el de antes.
- **Reintentos y aprobación monetaria.** Tras el primer envío las series quedan bloqueadas.
  - El reintento de un envío incierto repite exactamente el mismo cuerpo, con el mismo `registroUnico` y las mismas series. También la recuperación del comprobante tras una aprobación `Ejecutada`.
  - Excepción: un `400 DATOS_INVALIDOS` sobre `piezas.N`. No registra nada, así que se marcan las series rechazadas y se pueden corregir para reenviar con el mismo `registroUnico`.
- **Cambios de política.**
  - `409 SERIES_EFECTIVO_NO_COINCIDEN` en el envío es un rechazo definitivo: no se ofrece reintentar. «Volver a editar» repite la prevalidación con otro `registroUnico`.
  - Una solicitud `Fallida` con `codigoError` `SERIES_EFECTIVO_NO_COINCIDEN` explica que la operación no se registró y ofrece una nueva.
  - En ningún caso se muestra comprobante ni éxito antes de que el backend confirme la operación.
- **Cobro de crédito (E9-09).**
  - Usa la misma sección y validación de series que el depósito.
  - Explica los rechazos de series sin el texto técnico, con la acción de esa pantalla («Revisar efectivo»).
  - Muestra `excedenteLimiteEfectivo` con el mismo aviso de devolución a bóveda que el depósito.

## Registro posterior y operaciones históricas

`POST /caja/depositos/{id}/series` se conserva. Qué falta registrar lo decide `seriesPorRegistrar`:

- **Con `seriesPendientes`**, que viene en todo comprobante del backend actualizado, el backend dice qué falta.
  - En una operación registrada en el acto es `[]`, también en la repetición idempotente (200), que devuelve el comprobante original.
  - Por eso el registro posterior no puede aparecer en operaciones nuevas.
  - El comprobante muestra además el resumen de `seriesRegistradas`.
- **Sin `seriesPendientes` y con `denominacionesConSerie`** es un comprobante anterior al registro en el acto.
  - Conserva el registro posterior de siempre para las denominaciones que el envío no llevó.

## Errores

| Código | Mensaje |
| --- | --- |
| `SERIES_EFECTIVO_NO_COINCIDEN` | Registrar una serie distinta por billete y revisar de nuevo la operación («Volver a editar» o, en el cobro de crédito, «Revisar efectivo») |
| `400 DATOS_INVALIDOS` en `piezas.N` | Marca las series y pide corregirlas |
| `LIMITE_SERIES_SUPERADO` | Hasta 1000 series por denominación |
| `SERIES_NO_ADMITIDAS_EN_OPERACION` | Los aportes con billetes que requieren serie aún no están habilitados |
| `SERIE_INVALIDA`, `SERIES_REPETIDAS`, `SERIES_NO_COINCIDEN_CON_CANTIDAD`, `SERIES_SUPERAN_MONTO` | Series rechazadas, la operación no se registró |
| `SERIE_YA_REGISTRADA`, `SERIES_SUPERAN_DESGLOSE`, `DENOMINACION_SIN_SERIE` | Registro posterior sobre una operación que ya tiene sus series |

Todos son rechazos definitivos, no envíos inciertos.

## Apertura de la ventanilla y asignaciones (E1-04)

Con `fix/e104-asignacion-caja-institucional`, la agencia principal vigente de E1-04 es la única fuente de la asignación del cajero. `Caja.CajerosAsignadosAgencia` queda como historia. El frontend no replica esa regla: solo presenta lo que responde el backend.

| Respuesta | Dónde | Mensaje |
| --- | --- | --- |
| `409 AGENCIA_NO_ACTIVA` | Abrir jornada | No se puede abrir la ventanilla porque su agencia está inactiva |
| `409 CAJERO_NO_ASIGNADO_A_AGENCIA` | Abrir jornada | La ventanilla no es de la agencia principal vigente del cajero, o no tiene una asignada. Quien administra los accesos debe revisarla |
| `409 ASIGNACIONES_CAJA_OCUPADAS` | Altas, traslados y cambios de rol de usuarios; baja de agencias | Hay otra modificación de asignaciones en curso; volver a intentarlo |

- En usuarios, `ASIGNACIONES_CAJA_OCUPADAS` conserva el manejo existente: recarga las asignaciones y habilita el reintento tras consultar el estado.
- El backend retiró `CORTE_CAJA_PENDIENTE`; su mensaje se eliminó del frontend.
- Esa rama tampoco tiene migración. Puede desplegarse antes o después de este frontend: con el backend anterior, la apertura sigue respondiendo como hasta ahora.

## Observaciones del contrato

- El ejemplo de `registroUnico` del contrato es un UUID, pero el esquema exige 12 caracteres alfanuméricos. El frontend ya envía 12.
- El comprobante devuelve `denominacionesConSerie` aunque las series ya estén registradas. Por eso el registro posterior se decide con `seriesPendientes`, no con ese campo.
- El pago de la redención (E7-10) no se prevalida y no lleva series, porque es un egreso.
