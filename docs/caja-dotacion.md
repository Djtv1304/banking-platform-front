# Caja · Dotación inicial: ajustes y bandeja del supervisor

Rama `fix/frontend-caja-dotacion-ajustes`, basada en `develop` en `7142e79`. Contrato de referencia: módulo `caja` del backend en `develop` (CAJ-03, CAJ-04 y CAJ-07; ver `Backend/docs/CAJ-07-doble-custodia.md`).

## Ajustes

- **`503 CONFIGURACION_INCOMPLETA` es una respuesta definitiva.**
  - En Caja sale de validadores previos o de la única transacción del núcleo de operaciones, que se revierte entera.
  - La interfaz indica que la operación no se registró y no la trata como resultado incierto.
  - Los demás 5xx y la falta de respuesta siguen siendo inciertos.
- **Mínimo de apertura.**
  - La jornada actual (`/jornadas/actual`) trae `montoMinimoApertura`. El diálogo de la dotación INICIAL lo muestra y avisa si el total no lo alcanza.
  - Ante `409 DOTACION_INICIAL_INSUFICIENTE`, el mensaje incluye el `montoRequerido` que devuelve el backend.
  - El backend sigue siendo quien decide: el aviso no bloquea el envío.
- **Mensajes por código.**
  - `DOTACION_INICIAL_INSUFICIENTE`, `DOTACION_INICIAL_YA_CONFIRMADA` y `DOTACION_INICIAL_CUADRE_EXISTENTE`, con textos distintos para el cajero y para el supervisor.
  - `FUERA_DE_HORARIO`, `HORARIO_NO_CONFIGURADO`, `CALENDARIO_SIN_FECHA`, `DIA_CERRADO` y `PERIODO_CERRADO`.

## Bandeja del supervisor: `asignadaAMi`

La limitación de la bandeja quedó resuelta en backend (CAJ-07, #737; ver «Bandeja del supervisor: `asignadaAMi`» en `Backend/docs/CAJ-07-doble-custodia.md`). La sesión trae el id de WorkOS y `autorizadoPor` el id interno, así que el frontend no los compara: cada `SolicitudDotacion` incluye `asignadaAMi`, que calcula el servidor con la identidad autenticada.

**Contrato en el frontend.** `asignadaAMi: z.boolean().optional()`, sin valor por defecto. La ausencia no se convierte en `false`, porque bloquearía acciones legítimas mientras siga desplegado un backend anterior.

| Valor recibido | Bandeja |
| --- | --- |
| `true` | Ofrece Confirmar entrega y Rechazar. |
| `false` | Muestra la solicitud como información, con «La resuelve otro supervisor», sin acciones. |
| Ausente | Comportamiento anterior: ofrece las acciones y decide el backend. |

**Respuestas del backend.**
- Tras cualquier respuesta, también un `403`, la lista se vuelve a pedir. No hay reintentos automáticos.
- `403 AUTORIZADOR_NO_ASIGNADO` o `403 DOBLE_CUSTODIA` quitan las acciones de esa fila mientras la página está abierta, aunque la lista diga `true`: esa asignación no cambia.
- `403 AUTORIZADOR_NO_VALIDO` (habilitación revocada después de la consulta) muestra un mensaje propio del supervisor y no marca la fila.

**No es un control de seguridad.** El indicador solo orienta la bandeja y no se guarda entre sesiones. Confirmar y rechazar vuelven a validar doble custodia, rol, agencia, asignación y habilitación.

**Pendiente.** Cuando todos los ambientes expongan el campo, la condición puede pasar a `asignadaAMi === true` y el campo a obligatorio en el esquema.

## Pruebas

- Vitest: `src/features/caja/lib/caja.test.ts` y `src/features/caja/lib/dotacion.test.ts`.
- Playwright: `e2e/caja-dotacion.spec.ts`, incluida en `npx playwright test -c e2e/caja-integracion.config.ts`. Usa respuestas simuladas según el contrato y no sustituye una prueba con sesiones reales.
