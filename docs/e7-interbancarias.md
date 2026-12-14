# E7-14 y E7-15 · Transferencias interbancarias

Rama `feat/frontend-e7-interbancarias`, basada en `develop` en `bd0c251` (incluye Caja, PR #269). El contrato aplicado es el del backend integrado en `develop` con el PR #732 (`0bcf9d66`). Su OpenAPI, `router.py` y `contratos.py` son idénticos a los de `c10b6e52`, revisados durante la implementación.

## Alcance

- **E7-14 · Enviadas** (`/interbancarias/enviadas`).
  - Alta de órdenes, seguimiento de la intención `202`, detalle con historial y cancelación de órdenes en `Creada`.
  - Generación del lote por corte, descarga con verificación SHA-256 y registro del resultado (acreditada o rechazada con motivo del catálogo).
- **E7-15 · Recibidas** (`/interbancarias/recibidas`).
  - Recepción individual y por archivo CSV, con revisión previa en el navegador.
  - Detalle del lote recibido, partidas paginadas por cursor y resolución de partidas en tránsito: asignación a una cuenta o devolución.

### Acceso

- Los permisos son los del contrato: `tib-orden-crear`, `tib-monetaria:aprobar`, `tib-orden:aprobar`, `tib-lote-operar`, `tib-recibidas-preparar` y `tib-recibidas:aprobar`.
- Ningún rol los tiene por defecto; los asigna Seguridad en WorkOS.
- Además del permiso, crear órdenes exige ASESOR o CAJERO, y preparar recepciones o resolver el tránsito exige CONTADOR o SUPERVISOR.
- El menú y las rutas se muestran solo con alguna capacidad `tib-`. El backend valida cada acción.

### Estados

- Un `202` indica que la solicitud fue aceptada, no que se aplicó.
- La pantalla consulta la intención, la orden, el lote o la resolución y solo muestra el resultado cuando el backend confirma un estado final.
- Las aprobaciones `TIB-MONETARIA`, `TIB-ORDEN`, `TIB-LOTE` y `TIB-RESOLUCION` pasan por la bandeja existente. Al resolverlas se vuelven a leer las vistas interbancarias.

### Idempotencia

- Cada operación con efecto envía `Idempotency-Key`.
- La clave se guarda en `sessionStorage` durante 12 horas, indexada por organización, usuario, agencia, operación y huella SHA-256 del contenido. No se guardan importes, cuentas ni nombres.
- Ante una respuesta incierta (sin respuesta, `408`, `429`, `5xx` o los códigos que el backend pide reintentar), el reintento conserva la clave y bloquea la corrección de los datos.
- Las claves se borran al cerrar o expirar la sesión y al cambiar de usuario u organización.
- `503 CONFIGURACION_INTERBANCARIA_INCOMPLETA` es definitivo: el backend revierte la transacción.

### Órdenes en `Revision`

- Solo se ofrece registrar el resultado si esta pestaña conserva la clave original. En ese caso se reenvían los mismos datos con la misma clave.
- En otra pestaña, otro navegador u otra sesión, la pantalla pide escalar la orden a soporte.
- No se genera una clave nueva ni se permite registrar otro resultado.

### Banderas apagadas

- `FUNCION_INTERBANCARIA_SALIDA` y `FUNCION_INTERBANCARIA_RECEPCION` bloquean, con `404 FUNCION_NO_DISPONIBLE`, solo el alta de órdenes, su aplicación monetaria y la recepción.
- La pantalla lo presenta como un aviso informativo. Lotes, resultados, tránsito, descargas y consultas siguen disponibles, igual que en el backend.

### Límites de archivo

- El frontend aplica solo el máximo técnico del contrato: 1 048 576 bytes y la validación de columnas y montos.
- El límite piloto de 100 líneas por agencia no es una restricción del frontend: lo hace cumplir el backend y la pantalla muestra su rechazo.

## Limitaciones del backend pendientes de coordinación

1. **Catálogo de tipos de cuenta de destino.**
   - El contrato solo exige el formato `^[A-Za-z0-9_-]{1,20}$`, y la fase 2 del backend deja el catálogo pendiente.
   - El campo es texto libre con esa validación. No se inventaron códigos.
2. **Reactivación de resultados en `Revision` sin la clave original.**
   - El backend solo acepta repetir el resultado con la misma clave y los mismos datos. `trabajos.reactivar` es interno y no tiene endpoint.
   - Opciones a valorar en el backend:
     - un endpoint autorizado de reactivación, con actor y motivo;
     - o aceptar contenido idéntico aunque cambie la clave.
   - Mientras tanto, la orden se escala a soporte.
3. **Consulta de banderas y límites vigentes.**
   - No hay endpoint público para conocer si las banderas están encendidas ni cuáles son los límites efectivos por agencia.
   - El frontend se entera por el rechazo del backend y no anticipa el estado.
4. **Verificación de extremo a extremo en backend-dev2.**
   - backend-dev2 rechaza con `403 ORIGEN_NO_PERMITIDO` toda petición que no llegue por el canal autorizado.
   - Las pruebas de navegador usan respuestas simuladas según el contrato. No hubo verificación contra el entorno desplegado.

## Requisitos de habilitación

- Configuración institucional interbancaria y cuentas contables asociadas, sin las cuales el backend responde `503 CONFIGURACION_INTERBANCARIA_INCOMPLETA`.
- Permisos `tib-*` asignados en WorkOS a los usuarios piloto, con los roles que exige cada acción.
- Catálogo de tipos de cuenta de destino (limitación 1).
- Los seis eventos de auditoría pendientes del backend.
- Banderas encendidas en una agencia piloto, en la fecha de vigencia acordada.
- Acceso por el canal autorizado para una prueba de extremo a extremo con identidades reales, con solicitante y aprobador distintos.

## Reproducción

```powershell
npx tsc -b
npm run lint
npx vitest run
npm run build
npx playwright test -c e2e/caja-integracion.config.ts
npx playwright test -c e2e/interbancarias.config.ts
```
