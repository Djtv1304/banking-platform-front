# BPM-I01: pendientes fuera del PR del frontend

Hallazgos de la revisión del 31/12/2026. Ninguno se corrige en el PR de #1101: el backend y el mantenimiento general
van aparte.

## Correcciones de backend

Rutas y archivos de `Banking-Platform`, rama `develop` en el contrato `88752ec3`.

### 1. El ASESOR no puede buscar los créditos que sí puede refinanciar

- **Hoy:** cotizar y solicitar una refinanciación exige el permiso `cre-refinanciar`, que el ASESOR tiene. La cartera del
  cliente (`GET /creditos/clientes/{idCliente}/cartera`) y el seguimiento (`GET /creditos/{idCredito}/seguimiento`) exigen
  AUDITOR, CONTADOR o ADMIN para todo el router (`creditos/seguimiento_api.py`).
- **Efecto:** el ASESOR debe conseguir el número interno del crédito y escribirlo a mano.
- **Corrección propuesta:** una consulta de solo lectura protegida con `cre-refinanciar`, que devuelva los créditos en los
  que el cliente es titular con lo mínimo para elegir: identificador, número, estado y capital pendiente. Es preferible a
  añadir ASESOR al router de seguimiento, que además abriría pagos, expediente y auditoría.
- **Debe conservar:** el filtro por la agencia activa y autorizada, y la cooperativa tomada de la sesión.
- **Se acepta cuando:**
  - un ASESOR con `cre-refinanciar` obtiene los créditos del cliente en su agencia;
  - sin el permiso recibe 403;
  - no obtiene créditos de otra agencia ni de otra cooperativa;
  - sigue sin acceso al seguimiento, el expediente y la auditoría.
- **Después, en el frontend:** el selector de crédito de Refinanciamiento, hoy limitado a ADMIN, usa esa consulta.

### 2. Las exigencias de aprobación no se conocen antes de decidir un refinanciamiento

| Respuesta | Trae hoy | Falta |
|---|---|---|
| `POST` de la solicitud (`RecepcionRevision`) | Nivel y firmas requeridas | Ponderación, órganos y motivos |
| `GET /creditos/refinanciaciones/pendientes` (`RevisionPendiente`) | Condiciones y `puedeDecidir` | Nivel, firmas y ponderación requeridas; órganos; motivos; firmas y ponderación reunidas |
| Decisión (`ResultadoDecision`) | Todo lo anterior | Nada |

- **Efecto:** quien aprueba no ve qué órgano corresponde ni cuánto falta hasta después de registrar su decisión.
- **Corrección propuesta:** devolver esos campos en la bandeja y en la recepción, con los nombres que ya usa
  `ResultadoDecision`. La bandeja ya calcula la exigencia para obtener `puedeDecidir` (`exigencia_vigente` y `con_votos`,
  en `creditos/refinanciacion_decision.py`): basta con exponer ese resultado, sin duplicar la regla.
- **Se acepta cuando:**
  - antes de la primera decisión, la bandeja muestra la misma exigencia que devuelve la decisión;
  - tras una firma de dos, muestra 1 de 2 y la ponderación reunida;
  - un cambio de configuración que sube la exigencia se refleja en ambas respuestas;
  - los campos se añaden sin cambiar los actuales.
- **Después, en el frontend:** la bandeja reutiliza la tarjeta de exigencias que ya muestra el expediente de crédito.

## Defectos preexistentes del frontend

| Dónde | Qué ocurre | Causa y corrección |
|---|---|---|
| `e2e/area-creditos.spec.ts`, «abre CRE-01 desde Reportes» | No llega la descarga | Prueba incompleta: no simula `GET /aprobaciones?bandeja=mias`. Sin esa respuesta, la pantalla bloquea la exportación a propósito. Añadirla a la simulación |
| `e2e/seguimiento-mora.spec.ts`, periodos de mora | Espera `REVISION_MANUAL` | Prueba desactualizada: la pantalla ya muestra «Revisión manual». Actualizar el texto esperado |
| Menú lateral a 375 px | Los textos se superponen con el menú abierto | Defecto visual; causa sin investigar |

Seguimiento, Pagos y Solicitudes conservan su organización anterior. No es un defecto: queda como mejora independiente.

## Dependencias con vulnerabilidades

El PR no añade ni actualiza dependencias.

**`develop` y la rama del PR:** `npm audit` informa de cuatro paquetes con severidad moderada, ninguno alto ni crítico.

| Paquete | Versiones afectadas |
|---|---|
| `minimatch` | 11.0.0 a 11.0.24 |
| `@isaacs/nonrecursive-glob-match` | 1.0.1 a 1.1.10 |
| `postcss-selector-parser` | 7.0.0 a 7.1.7 |
| `semver` | 6.0.0 a 6.3.1 y 7.0.0 a 7.8.5 |

Solo están en herramientas de desarrollo (ESLint, shadcn y Wrangler): `npm audit --omit=dev` no informa de ninguna. Los
cuatro tienen corrección disponible.

**`master`:** Dependabot mantiene siete alertas abiertas (una crítica, dos altas y cuatro medias) porque analiza la rama
por defecto. Seis ya están corregidas en `develop`: `vite`, `axios`, `cross-spawn` (dos) y `minimatch` (dos). Queda
`postcss-selector-parser`, incluida en la tabla. Llevar `develop` a `master` cierra las seis; las cuatro moderadas
necesitan un PR de mantenimiento propio.
