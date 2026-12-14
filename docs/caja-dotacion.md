# Caja · Dotación inicial: ajustes y limitación pendiente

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

## Limitación pendiente con backend: bandeja del supervisor

**Situación.** La bandeja «Dotaciones por confirmar» muestra todas las solicitudes pendientes de las jornadas abiertas de la agencia. Solo el supervisor que eligió el cajero puede resolver cada una. El backend lo valida y responde `403 AUTORIZADOR_NO_ASIGNADO` a cualquier otro.

**Por qué el frontend no puede filtrarlas de antemano.**
- La sesión (`GET /auth/me`) solo identifica al usuario con su id de WorkOS (`idUsuario: "user_..."`).
- Cada solicitud (`SolicitudDotacion`) identifica al supervisor con su id interno (`autorizadoPor`, de `Organizacion.Usuarios.UsuarioID`).
- Ningún endpoint al que accede el SUPERVISOR relaciona los dos identificadores.
- Filtrar exigiría deducirlos o inventarlos, y no se hace.

**Lo que hace hoy la interfaz.**
- Cuando el backend responde `403 AUTORIZADOR_NO_ASIGNADO` o `403 DOBLE_CUSTODIA` a una solicitud, esa fila muestra «La resuelve otro supervisor» y deja de ofrecer Confirmar y Rechazar. La asignación de una solicitud no cambia.
- La marca vive solo mientras la página está abierta y no se deduce nada sobre las demás filas.

**Opciones para coordinar con backend.** Cualquiera de las dos permite mostrar solo las propias sin debilitar el control del servidor:
1. Exponer el id interno del usuario de la sesión en `GET /auth/me`, por ejemplo con `idInterno`.
2. Incluir en cada `SolicitudDotacion` un indicador calculado por el servidor para la sesión actual, por ejemplo `asignadaASesion: boolean`.

El backend debe mantener en ambos casos la validación de `AUTORIZADOR_NO_ASIGNADO` al confirmar y al rechazar.

## Pruebas

- Vitest: `src/features/caja/lib/caja.test.ts` y `src/features/caja/lib/dotacion.test.ts`.
- Playwright: `e2e/caja-dotacion.spec.ts`, incluida en `npx playwright test -c e2e/caja-integracion.config.ts`. Usa respuestas simuladas según el contrato y no sustituye una prueba con sesiones reales.
