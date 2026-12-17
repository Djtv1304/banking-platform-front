# Clientes: búsqueda y ficha general ES/EN — cierre local

2026-12-16. Checkout existente C:/Users/andre/.codex/worktrees/enquo-localizacion-completa/banking-platform-front. Rama `feat/frontend-localizacion-completa-local`, HEAD/base `68ac8bc8f41a9a4e01a478beba2fe85aa46b5cd5`. Sin commit, push ni merge.

## Corte cerrado

Búsqueda de clientes, cabecera/Identidad y datos de contacto principal de ficha, y diálogo de edición de datos ordinarios/sensibles. Se reutilizó la localización previa de filtros, formularios y selector; la ruta ya estaba habilitada para idioma global. Fechas de ficha siguen el idioma elegido sin cambiar su valor de calendario. Etiquetas conocidas de documento/estado se traducen por código; códigos o estados desconocidos permanecen literales.

Se conservan filtros, orden y página ES→EN→ES y al retornar de ficha mediante el recorrido existente. La ficha y el diálogo conservan ID de cliente, borrador y máscara de datos sensibles. Guardar una sección mantiene el borrador pendiente de la otra. No se modifica lógica de permisos, MFA, revelación, validación, aprobación ni payloads.

Los mensajes de error externos desconocidos se conservan aunque coincidan con una clave del catálogo; códigos e instrucciones propios comprobados se traducen. Nombres, razón social, nombre comercial, opciones de actividad económica/clase documental suministradas por API y datos personalizados no se traducen arbitrariamente.

Riesgo queda expresamente pendiente. También quedan fuera cambios de estado/historial de cliente, direcciones y correos secundarios, documentos/archivos, relacionados/tutores, situación financiera, cartera y Productos. Los textos de navegación pertenecen al shell de ficha; traducir su etiqueta no acredita ni modifica esos contenidos. Se revirtieron los ajustes nuevos que retiraban el scope de Productos, cambiaban su indicador o la rama de solicitudes de crédito. Los avances y restricciones anteriores se conservan.

## Evidencia

- Vitest inicial: seis archivos, 34/34. consulta, FichaClientePage, ErrorCliente, EditarClienteForm, GestionCliente e integridad language. Reutiliza pruebas existentes y añade regresión de error externo con mensaje Activo.
- Chrome primera ronda: búsqueda/retorno, edición natural y ficha jurídica aprobados. El caso CAJERO detectó un defecto real: el estado desconocido Guardar se convertía en Save por coincidencia de texto. Se corrigió con esEstadoCliente basado en ESTADOS_CLIENTE, tanto en listado como en ficha/cabecera.
- Tras corregir, se repitieron solo tres archivos unitarios consumidores afectados: 13/13. Se conserva el total de 34 casos distintos, no 47. Chrome ejecutó únicamente CAJERO corregido y fallo de consulta pendiente: 2/2. Total cinco escenarios distintos aprobados; los tres primeros no se repitieron.
- Búsqueda: nombre, estado, agencia de registro, tipo, orden y página 2 conservados al alternar y volver desde ficha; filtros enviados por POST, sin datos en URL. Cliente 42 seleccionado y documento enmascarado conservados.
- Natural: borradores de identidad y celular conservados con diálogo abierto ES→EN→ES. Primer PATCH ficticio devuelve error externo Activo, que permanece literal en inglés; reintento simulado guarda solo celular y mantiene el borrador de identidad. Aviso de éxito ES/EN reactivo.
- Jurídico: razón social/nombre comercial y selección de actividad económica conservados con diálogo abierto, incluidas opciones personalizadas. Sin envíos.
- CAJERO: ficha reducida sin edición ni Riesgo, máscara intacta y estado desconocido Guardar literal en ficha y listado ES/EN. Fallo de consulta: recuperación traducida, ID/ruta conservados.
- Los cinco escenarios interceptan toda API; fuera de mocks solo se permiten GET/HEAD locales. Se comprueban solicitudes inesperadas y una única carga de documento por escenario. Dos PATCH de celular se responden exclusivamente en memoria. Cero escrituras reales; no se acredita MFA/WorkOS, revelación ni ejecución de negocio real.
- Validaciones HTML nativas siguen el idioma del navegador; no se atribuyen al catálogo de Enquo. No se cambia su comportamiento.
- ESLint focalizado aprobado. Tipos globales: salida 2 con los mismos 12 diagnósticos previos de Bóveda, Caja, Contabilidad y pantallas de Productos de Organización; ninguno en este corte. No se declara build global aprobado.
- Agente ligero editó y corrigió el alcance; Terra revisó fuente/fixtures y el guard de estados, sin cambios de permisos detectados. Principal integró y probó. Las huellas de 116 archivos anteriores protegidos permanecen intactas.

Captura revisada: outputs/localizacion-clientes-consulta-cierre-20261216/edicion-english.png en el proyecto ChatGPT. El error Activo es una respuesta externa ficticia deliberadamente conservada como texto literal.

Repetición focalizada, PowerShell desde el checkout: `$env:E104_SIMULADO='1'; npx --no-install playwright test e2e/localizacion-clientes-consulta.spec.ts --max-failures=1`. Adapta los escenarios existentes de preferencia-idioma al Vite E104; no sirve dist antiguo ni requiere build global. Vite usa 127.0.0.1:5176 durante las pruebas y se cierra al terminar. No es una URL persistente ni sesión real.

Se detiene el avance al cerrar este corte; no se declara cerrado todo Clientes ni se publica nada.
